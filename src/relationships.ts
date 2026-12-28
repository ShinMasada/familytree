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

function genderTerm(person: Person | undefined, neutral: string, male = neutral, female = neutral) {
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

function lineageKey(steps: RelationshipStep[]) {
  const parentCount = steps.filter((step) => step.kind === 'parent').length;
  if (!steps.slice(parentCount).every((step) => step.kind === 'child')) return undefined;
  return `${parentCount},${steps.length - parentCount}`;
}

function lineageLabel(family: Family, steps: RelationshipStep[]) {
  const first = steps[0];
  const last = steps.at(-1)!;
  const person = family.people[last.to];
  if (steps.length === 1) return stepLabel(last, person);

  const key = lineageKey(steps);
  if (key === '1,1') return siblingLabel(family, first.from, last.to);
  const terms = key ? kinshipLabels[key] : undefined;
  return terms ? genderTerm(person, ...terms) : undefined;
}

function marriagePathLabel(family: Family, steps: RelationshipStep[]) {
  const parts: string[] = [];
  let lineageStart = 0;

  function appendLineage(segment: RelationshipStep[]) {
    if (segment.length === 0) return;
    const label = lineageLabel(family, segment);
    if (label) parts.push(label);
    else parts.push(...segment.map((step) => stepLabel(step, family.people[step.to])));
  }

  for (const [index, step] of steps.entries()) {
    if (step.kind !== 'partner') continue;
    appendLineage(steps.slice(lineageStart, index));
    const partner = family.people[step.to];
    const label = parts.at(-1) === 'いとこ' && !step.status
      ? genderTerm(partner, '配偶者', '旦那', '嫁')
      : stepLabel(step, partner);
    parts.push(label);
    lineageStart = index + 1;
  }

  appendLineage(steps.slice(lineageStart));
  return parts.join('の');
}

function pathLabel(family: Family, steps: RelationshipStep[]) {
  const first = steps[0];
  const last = steps.at(-1)!;
  const person = family.people[last.to];
  const direct = lineageLabel(family, steps);
  if (direct) return direct;

  if (last.kind === 'partner' && last.status !== 'divorced') {
    const spouseOf = lineageKey(steps.slice(0, -1));
    if (spouseOf === '2,1' || spouseOf === '3,1') return genderTerm(person, ...kinshipLabels[spouseOf]);
  }
  if (first.kind === 'partner' && first.status !== 'divorced') {
    const spouseRelative = lineageKey(steps.slice(1));
    if (spouseRelative === '1,2' || spouseRelative === '1,3') return genderTerm(person, ...kinshipLabels[spouseRelative]);
  }

  return steps.some((step) => step.kind === 'partner') ? marriagePathLabel(family, steps) : '家系図上のつながり';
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
