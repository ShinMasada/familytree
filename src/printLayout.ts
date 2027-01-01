import { getLineage, type Family, type Lineage } from './family';

export const printPaper = { width: 297, height: 210, margin: 7 } as const;

export type TreeWriting = 'vertical' | 'horizontal';

export type TreePrintSettings = {
  branchIds: string[];
  from: number;
  through: number;
  includeBirthdays: boolean;
  writing: TreeWriting;
};

type Card = {
  personId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  partner: boolean;
  vertical?: boolean;
};
type PrintDiagram = {
  width: number;
  height: number;
  generations: { generation: number; x: number; y: number; width: number }[];
  cards: Card[];
  paths: string[];
  topDown?: boolean;
};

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
const branchGap = rowGap + 3;

function printHouseholds(unit: Lineage, showChildren: boolean) {
  const visible = unit.households.filter(({ union, children }) => union.people.length === 2 || (showChildren && children.length > 0));
  return (visible.length ? visible : [{ union: undefined, children: [] }]).map(({ union, children }, index) => ({
    partnerId: union?.people[1],
    showParent: index === 0 || Boolean(union?.people[1]),
    children: showChildren ? children : [],
  }));
}

export function layoutPrintTree(family: Family, settings: TreePrintSettings): PrintDiagram {
  const { branchIds, from, writing } = settings;
  const roots = new Set(family.branches.filter(({ id }) => branchIds.includes(id)).map(({ root }) => root));
  const root = getLineage(family, family.root);
  const selectedRoot = {
    ...root,
    households: root.households.map(({ union, children }) => ({
      union,
      children: children.filter(({ personId }) => roots.has(personId)),
    })),
  };
  const startingUnits = from === 1 ? [selectedRoot] : selectedRoot.households.flatMap(({ children }) => children);
  return writing === 'vertical' ? layoutDown(startingUnits, settings) : layoutAcross(family, startingUnits, settings);
}

function layoutAcross(family: Family, startingUnits: Lineage[], { from, through, includeBirthdays }: TreePrintSettings): PrintDiagram {
  const lastColumn = through - from;
  const cardWidth = 94;
  const columnGap = 22;
  const slots: number[] = [];
  const cards: Card[] = [];
  const paths: string[] = [];

  function heightFor(personId: string) {
    const { birthday, deathDate } = family.people[personId];
    return 26 + (includeBirthdays ? (Number(Boolean(birthday)) + Number(Boolean(deathDate))) * 10 : 0);
  }

  function measure(unit: Lineage, generation: number): Unit {
    const showChildren = generation < lastColumn;
    const households = printHouseholds(unit, showChildren).map(({ partnerId, showParent, children }) => {
      const cardHeight = partnerId ? Math.max(heightFor(unit.personId), heightFor(partnerId)) : heightFor(unit.personId);
      slots[generation] = Math.max(slots[generation] ?? 1, partnerId ? 2 : 1);

      const descendants = children.map((child) => measure(child, generation + 1));
      const siblings = descendants.every((child) => child.households.length === 1
        && !child.households[0].partnerId && !child.households[0].children.length);
      const perRow = siblings ? (generation + 1 < lastColumn ? 2 : 4) : 1;
      const rows = Array.from({ length: Math.ceil(descendants.length / perRow) }, (_, rowIndex): Row => {
        const units = descendants.slice(rowIndex * perRow, (rowIndex + 1) * perRow);
        slots[generation + 1] = Math.max(slots[generation + 1], units.length);
        return { units, height: Math.max(...units.map((child) => child.height)) };
      });
      const gap = generation + from === 1 ? branchGap : rowGap;
      const childrenHeight = rows.reduce((height, row) => height + row.height, Math.max(0, rows.length - 1) * gap);

      return { partnerId, showParent, cardHeight, children: rows, childrenHeight,
        height: Math.max(showParent ? cardHeight : 0, childrenHeight) };
    });
    const height = households.reduce((total, household) => total + household.height, (households.length - 1) * rowGap);
    return { personId: unit.personId, generation, height, households };
  }

  const plans = startingUnits.map((unit) => measure(unit, 0));
  let width = 0;
  const columns = slots.map((count, index) => {
    const column = { generation: from + index, x: width, y: 0, width: count * cardWidth + (count - 1) * cardGap };
    width += column.width + (index < slots.length - 1 ? columnGap : 0);
    return column;
  });

  function place(unit: Unit, top: number, offset = 0): Card {
    const { generation, households, personId } = unit;
    const x = columns[generation].x + offset;
    const first = households[0];
    const primary = { personId, x, y: top + (first.height - first.cardHeight) / 2, width: cardWidth, height: first.cardHeight, partner: false };
    let rowY = top;
    for (const household of households) {
      const { partnerId, cardHeight, height, children, childrenHeight, showParent } = household;
      const y = rowY + (height - cardHeight) / 2;
      const center = y + cardHeight / 2;
      const right = x + cardWidth;
      if (showParent) cards.push({ personId, x, y, width: cardWidth, height: cardHeight, partner: false });
      if (partnerId) {
        cards.push({ personId: partnerId, x: right + cardGap, y, width: cardWidth, height: cardHeight, partner: true });
        paths.push(`M ${right} ${center} h ${cardGap}`);
      }

      if (children.length) {
        const childGap = generation + from === 1 ? branchGap : rowGap;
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

  let height = columnHeadingHeight;
  plans.forEach((plan, index) => {
    if (index > 0) height += branchGap;
    place(plan, height);
    height += plan.height;
  });
  return { width, height, generations: columns, cards, paths };
}

type DownUnit = { personId: string; level: number; width: number; households: DownHousehold[] };
type DownHousehold = {
  partnerId?: string;
  showParent: boolean;
  children: DownUnit[];
  childrenWidth: number;
  width: number;
};

function layoutDown(startingUnits: Lineage[], { from, through, includeBirthdays }: TreePrintSettings): PrintDiagram {
  const cardGap = 4;
  const branchGap = 8;
  const levelGap = 64;
  const levels: { generation: number; cardWidth: number; cardHeight: number; pairGap: number }[] = [];
  const cards: Card[] = [];
  const paths: string[] = [];

  function span(items: { width: number }[], gap: number) {
    return items.reduce((width, item) => width + item.width, Math.max(0, items.length - 1) * gap);
  }

  function measure(unit: Lineage, level: number): DownUnit {
    const generation = from + level;
    const founder = generation === 1;
    const { cardWidth, pairGap } = levels[level] ??= {
      generation,
      cardWidth: founder ? 115 : 24,
      cardHeight: founder ? (includeBirthdays ? 56 : 40) : (includeBirthdays ? 132 : 106),
      pairGap: founder ? 14 : 5,
    };
    const childGap = founder ? branchGap : cardGap;
    const households = printHouseholds(unit, generation < through).map(({ partnerId, showParent, children }) => {
      const descendants = children.map((child) => measure(child, level + 1));
      const childrenWidth = span(descendants, childGap);
      const cardsWidth = partnerId ? 2 * cardWidth + pairGap : showParent ? cardWidth : 0;
      return { partnerId, showParent, children: descendants, childrenWidth, width: Math.max(cardsWidth, childrenWidth) };
    });
    // Place children of the parent alone to the left of that parent's couple and their children.
    households.sort((a, b) => Number(a.showParent) - Number(b.showParent));
    return { personId: unit.personId, level, households, width: span(households, cardGap) };
  }

  const plans = startingUnits.map((unit) => measure(unit, 0));
  const planWidth = span(plans, branchGap);
  const width = Math.max(760, planWidth);
  let height = 27;
  const rows = levels.map((level, index) => {
    const row = { ...level, y: height };
    height += level.cardHeight + (index < levels.length - 1 ? levelGap : 0);
    return row;
  });

  function place(unit: DownUnit, left: number): Card {
    const row = rows[unit.level];
    const childGap = row.generation === 1 ? branchGap : cardGap;
    let groupLeft = left;
    const groups = unit.households.map((household) => {
      const cardsWidth = household.partnerId ? 2 * row.cardWidth + row.pairGap : row.cardWidth;
      const card: Card = {
        personId: unit.personId,
        x: groupLeft + (household.width - cardsWidth) / 2,
        y: row.y,
        width: row.cardWidth,
        height: row.cardHeight,
        partner: false,
        vertical: row.generation > 1,
      };
      const group = { household, card, left: groupLeft };
      groupLeft += household.width + cardGap;
      return group;
    });
    const primary = groups.find(({ household }) => household.showParent)!.card;
    for (const { household, card, left: groupX } of groups) {
      const { showParent, partnerId, children } = household;
      if (showParent) cards.push(card);
      const source = showParent ? card : primary;
      let sourceX = source.x + source.width / 2;
      let sourceY = source.y + source.height;
      if (partnerId) {
        const right = card.x + card.width;
        const centerY = card.y + card.height / 2;
        cards.push({ ...card, personId: partnerId, x: right + row.pairGap, partner: true });
        paths.push(`M ${right} ${centerY} h ${row.pairGap}`);
        sourceX = right + row.pairGap / 2;
        sourceY = centerY;
      }
      if (children.length) {
        let childLeft = groupX + (household.width - household.childrenWidth) / 2;
        const targets = children.map((child) => {
          const target = place(child, childLeft);
          childLeft += child.width + childGap;
          return target;
        });
        const railY = row.y + row.cardHeight + levelGap * (showParent ? 0.58 : 0.34);
        const centers = targets.map((target) => target.x + target.width / 2);
        const stems = targets.map((target, index) => `M ${centers[index]} ${railY} V ${target.y}`);
        paths.push(`M ${sourceX} ${sourceY} V ${railY} M ${Math.min(sourceX, ...centers)} ${railY} H ${Math.max(sourceX, ...centers)} ${stems.join(' ')}`);
      }
    }
    return primary;
  }

  let left = (width - planWidth) / 2;
  for (const plan of plans) {
    place(plan, left);
    left += plan.width + branchGap;
  }
  cards.sort((a, b) => a.y - b.y || a.x - b.x);
  const generations = rows.map(({ generation, y }, index) => ({
    generation,
    x: 0,
    y: index === 0 ? y - 23 : y - levelGap + 2,
    width: 70,
  }));
  return { width, height, generations, cards, paths, topDown: true };
}
