import { getLineage, type Family, type Lineage } from './family';

export type PaperOrientation = 'portrait' | 'landscape';

export type TreePrintSettings = {
  branchIds: string[];
  through: number;
  includeBirthdays: boolean;
  orientation: PaperOrientation;
};

type Card = { personId: string; x: number; y: number; height: number; partner: boolean };

type Unit = { personId: string; generation: number; height: number; households: Household[] };
type Row = { units: Unit[]; height: number };
type Household = {
  partnerId?: string;
  showParent: boolean;
  cardHeight: number;
  height: number;
  children: Row[];
  childrenHeight: number;
};

const columnHeadingHeight = 27;
const cardGap = 8;
const rowGap = 5;

export function layoutPrintTree(family: Family, { branchIds, through, includeBirthdays, orientation }: TreePrintSettings) {
  const portrait = orientation === 'portrait';
  const cardWidth = portrait ? 84 : 94;
  const columnGap = portrait ? 16 : 22;
  const slots: number[] = [];
  const cards: Card[] = [];
  const paths: string[] = [];

  function heightFor(personId: string) {
    const { birthday, deathDate } = family.people[personId];
    return 26 + (includeBirthdays ? (Number(Boolean(birthday)) + Number(Boolean(deathDate))) * 10 : 0);
  }

  function measure(unit: Lineage, generation: number): Unit {
    const showChildren = generation + 1 < through;
    const visible = unit.households.filter(({ union, children }) => union.people.length === 2 || (showChildren && children.length > 0));
    const households = (visible.length ? visible : [{ union: undefined, children: [] }]).map(({ union, children }, index) => {
      const partnerId = union?.people[1];
      const showParent = index === 0 || Boolean(partnerId);
      const cardHeight = partnerId ? Math.max(heightFor(unit.personId), heightFor(partnerId)) : heightFor(unit.personId);
      slots[generation] = Math.max(slots[generation] ?? 1, partnerId ? 2 : 1);

      const descendants = showChildren ? children.map((child) => measure(child, generation + 1)) : [];
      const siblings = descendants.every((child) => child.households.length === 1
        && !child.households[0].partnerId && !child.households[0].children.length);
      const perRow = siblings ? (portrait || generation + 2 < through ? 2 : 4) : 1;
      const rows = Array.from({ length: Math.ceil(descendants.length / perRow) }, (_, rowIndex): Row => {
        const units = descendants.slice(rowIndex * perRow, (rowIndex + 1) * perRow);
        slots[generation + 1] = Math.max(slots[generation + 1], units.length);
        return { units, height: Math.max(...units.map((child) => child.height)) };
      });
      const gap = generation === 0 ? rowGap + 3 : rowGap;
      const childrenHeight = rows.reduce((height, row) => height + row.height, Math.max(0, rows.length - 1) * gap);

      return { partnerId, showParent, cardHeight, children: rows, childrenHeight,
        height: Math.max(showParent ? cardHeight : 0, childrenHeight) };
    });
    const height = households.reduce((total, household) => total + household.height, (households.length - 1) * rowGap);
    return { personId: unit.personId, generation, height, households };
  }

  const roots = new Set(family.branches.filter(({ id }) => branchIds.includes(id)).map(({ root }) => root));
  const root = getLineage(family, family.root);
  const plan = measure({
    ...root,
    households: root.households.map(({ union, children }) => ({
      union,
      children: children.filter(({ personId }) => roots.has(personId)),
    })),
  }, 0);
  let width = 0;
  const columns = slots.map((count, generation) => {
    const column = { x: width, width: count * cardWidth + (count - 1) * cardGap };
    width += column.width + (generation < slots.length - 1 ? columnGap : 0);
    return column;
  });

  function place(unit: Unit, top: number, offset = 0): Card {
    const { generation, households, personId } = unit;
    const x = columns[generation].x + offset;
    const first = households[0];
    const primary = { personId, x, y: top + (first.height - first.cardHeight) / 2, height: first.cardHeight, partner: false };
    let rowY = top;
    for (const household of households) {
      const { partnerId, cardHeight, height, children, childrenHeight, showParent } = household;
      const y = rowY + (height - cardHeight) / 2;
      const center = y + cardHeight / 2;
      const right = x + cardWidth;
      if (showParent) cards.push({ personId, x, y, height: cardHeight, partner: false });
      if (partnerId) {
        cards.push({ personId: partnerId, x: right + cardGap, y, height: cardHeight, partner: true });
        paths.push(`M ${right} ${center} h ${cardGap}`);
      }

      if (children.length) {
        const childGap = generation === 0 ? rowGap + 3 : rowGap;
        const railX = columns[generation + 1].x - columnGap * (showParent ? 0.5 : 0.25);
        let childTop = rowY + (height - childrenHeight) / 2;
        const stops = children.map((row) => {
          const targets = row.units.map((child, index) =>
            place(child, childTop + (row.height - child.height) / 2, index * (cardWidth + cardGap)));
          childTop += row.height + childGap;
          if (targets.length === 1) {
            const target = targets[0];
            const targetY = target.y + target.height / 2;
            return { y: targetY, path: `M ${railX} ${targetY} H ${target.x}` };
          }
          const targetY = Math.min(...targets.map((target) => target.y)) - 2;
          const last = targets[targets.length - 1];
          const stems = targets.map((target) => `M ${target.x + cardWidth / 2} ${targetY} V ${target.y}`);
          return { y: targetY, path: `M ${railX} ${targetY} H ${last.x + cardWidth / 2} ${stems.join(' ')}` };
        });
        let startY = center;
        let start = `M ${right} ${center}`;
        if (partnerId) {
          startY = y - 2;
          start = `M ${right + cardGap / 2} ${center} V ${startY}`;
        } else if (!showParent) {
          const parentBottom = primary.y + primary.height;
          startY = parentBottom + 2;
          start = `M ${primary.x + cardWidth / 2} ${parentBottom} V ${startY}`;
        }
        const railY = stops.map((stop) => stop.y);
        paths.push(`${start} H ${railX} M ${railX} ${Math.min(startY, ...railY)} V ${Math.max(startY, ...railY)} ${stops.map((stop) => stop.path).join(' ')}`);
      }
      rowY += height + rowGap;
    }
    return primary;
  }

  place(plan, columnHeadingHeight);
  return { width, height: plan.height + columnHeadingHeight, cardWidth, columns, cards, paths };
}
