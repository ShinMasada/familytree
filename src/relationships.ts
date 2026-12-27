import type { Family, Union } from './family';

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

export function stepLabel(step: RelationshipStep) {
  if (step.kind === 'parent') return '親';
  if (step.kind === 'child') return '子ども';
  if (step.status === 'divorced') return '元配偶者';
  if (step.status === 'remarried') return '配偶者（再婚）';
  return '配偶者';
}

const kinshipLabels: Record<string, string> = {
  '0,2': '孫',
  '0,3': 'ひ孫',
  '2,0': '祖父母',
  '3,0': '曽祖父母',
  '1,2': 'おい・めい',
  '2,1': 'おじ・おば',
  '1,3': 'きょうだいの孫',
  '3,1': '祖父母のきょうだい',
  '2,2': 'いとこ',
  '2,3': 'いとこの子ども',
  '3,2': '親のいとこ',
  '3,3': 'はとこ',
};

function pathLabel(steps: RelationshipStep[], links: Map<string, RelationshipStep[]>) {
  if (steps.length === 1) return stepLabel(steps[0]);
  if (steps.some((step) => step.kind === 'partner')) return '婚姻を通じたつながり';

  const parentCount = steps.filter((step) => step.kind === 'parent').length;
  if (steps.slice(parentCount).some((step) => step.kind === 'parent')) return '家系図上のつながり';

  const childCount = steps.length - parentCount;
  if (parentCount === 1 && childCount === 1) {
    const parents = (id: string) => (links.get(id) ?? []).filter((step) => step.kind === 'parent').map((step) => step.to);
    const firstParents = parents(steps[0].from);
    const secondParents = parents(steps[1].to);
    const shared = firstParents.filter((id) => secondParents.includes(id));
    return firstParents.length > 1 && secondParents.length > 1 && shared.length === 1 ? '片親が同じきょうだい' : 'きょうだい';
  }

  return kinshipLabels[`${parentCount},${childCount}`] ?? '家系図上のつながり';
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
  return { people: [from, ...steps.map((step) => step.to)], steps, label: pathLabel(steps, links) };
}
