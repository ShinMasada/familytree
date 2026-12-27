import type { Family, Person, Union } from './family';

export type RelationshipStep = {
  from: string;
  to: string;
  kind: 'parent' | 'child' | 'partner';
  unionId: string;
  status?: Union['status'];
};

export type RelationshipPath = {
  people: string[];
  steps: RelationshipStep[];
  label: string;
};

function genderTerm(person: Person | undefined, neutral: string, male = `${neutral}（男性）`, female = `${neutral}（女性）`) {
  if (person?.gender?.label === '男性') return male;
  if (person?.gender?.label === '女性') return female;
  return neutral;
}

export function stepLabel(step: RelationshipStep, person?: Person) {
  if (step.kind === 'parent') return genderTerm(person, '親', '父', '母');
  if (step.kind === 'child') return genderTerm(person, '子ども', '息子', '娘');
  if (step.status === 'divorced') return genderTerm(person, '元配偶者', '元夫', '元妻');
  if (step.status === 'remarried') return genderTerm(person, '配偶者（再婚）', '夫（再婚）', '妻（再婚）');
  return genderTerm(person, '配偶者', '夫', '妻');
}

export function parentsOf(family: Family, personId: string) {
  return [...new Set(family.unions
    .filter(({ id }) => family.childrenByUnion[id]?.includes(personId))
    .flatMap(({ people }) => people))];
}

function birthOrderKey(person: Person) {
  if (!person.birthday) return undefined;
  const [month, day, year] = person.birthday;
  return year === undefined ? undefined : year * 10_000 + month * 100 + day;
}

export function siblingLabel(family: Family, from: string, to: string) {
  const sibling = family.people[to];
  const fromDate = birthOrderKey(family.people[from]);
  const toDate = birthOrderKey(sibling);
  let label = genderTerm(sibling, 'きょうだい', '兄・弟', '姉・妹');
  if (fromDate !== undefined && toDate !== undefined) {
    if (toDate < fromDate) label = genderTerm(sibling, '年上のきょうだい', '兄', '姉');
    if (toDate > fromDate) label = genderTerm(sibling, '年下のきょうだい', '弟', '妹');
  }

  const firstParents = parentsOf(family, from);
  const secondParents = parentsOf(family, to);
  const shared = firstParents.filter((id) => secondParents.includes(id));
  return firstParents.length > 1 && secondParents.length > 1 && shared.length === 1 ? `片親が同じ${label}` : label;
}

const kinshipLabels: Record<string, [neutral: string, male?: string, female?: string]> = {
  '0,2': ['孫'],
  '0,3': ['ひ孫'],
  '2,0': ['祖父母', '祖父', '祖母'],
  '3,0': ['曽祖父母', '曽祖父', '曽祖母'],
  '1,2': ['おい・めい', 'おい', 'めい'],
  '2,1': ['おじ・おば', 'おじ', 'おば'],
  '1,3': ['きょうだいの孫'],
  '3,1': ['祖父母のきょうだい', '大おじ', '大おば'],
  '2,2': ['いとこ'],
  '2,3': ['いとこの子ども'],
  '3,2': ['親のいとこ'],
  '3,3': ['はとこ'],
};

function pathLabel(family: Family, steps: RelationshipStep[]) {
  const last = steps.at(-1)!;
  const person = family.people[last.to];
  if (steps.length === 1) return stepLabel(last, person);
  if (steps.some((step) => step.kind === 'partner')) return '婚姻を通じたつながり';

  const parentCount = steps.filter((step) => step.kind === 'parent').length;
  if (steps.slice(parentCount).some((step) => step.kind === 'parent')) return '家系図上のつながり';
  const childCount = steps.length - parentCount;
  if (parentCount === 1 && childCount === 1) return siblingLabel(family, steps[0].from, last.to);

  const terms = kinshipLabels[`${parentCount},${childCount}`];
  return terms ? genderTerm(person, ...terms) : '家系図上のつながり';
}

export function findRelationship(family: Family, from: string, to: string): RelationshipPath | null {
  if (from === to || !family.people[from] || !family.people[to]) return null;

  const links = new Map<string, RelationshipStep[]>();
  function add(step: RelationshipStep) {
    const neighbors = links.get(step.from) ?? [];
    neighbors.push(step);
    links.set(step.from, neighbors);
  }

  for (const union of family.unions) {
    for (const child of family.childrenByUnion[union.id] ?? []) {
      for (const parent of union.people) {
        add({ from: child, to: parent, kind: 'parent', unionId: union.id });
        add({ from: parent, to: child, kind: 'child', unionId: union.id });
      }
    }
  }
  for (const { id, people: [left, right], status } of family.unions) {
    if (!right) continue;
    add({ from: left, to: right, kind: 'partner', unionId: id, status });
    add({ from: right, to: left, kind: 'partner', unionId: id, status });
  }

  const queue = [from];
  const previous = new Map<string, RelationshipStep>();
  const visited = new Set(queue);
  for (const id of queue) {
    if (id === to) break;
    for (const step of links.get(id) ?? []) {
      if (visited.has(step.to)) continue;
      visited.add(step.to);
      previous.set(step.to, step);
      queue.push(step.to);
    }
  }

  if (!previous.has(to)) return null;
  const steps: RelationshipStep[] = [];
  let cursor = to;
  while (cursor !== from) {
    const step = previous.get(cursor)!;
    steps.push(step);
    cursor = step.from;
  }
  steps.reverse();
  return { people: [from, ...steps.map((step) => step.to)], steps, label: pathLabel(family, steps) };
}
