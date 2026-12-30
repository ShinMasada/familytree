import { toHiragana, toRomaji } from 'wanakana';
import type { RelationshipPath } from './relationships';

export type Person = {
  surname: string | null;
  givenName: string | null;
  surnameReading: string | null;
  givenReading: string | null;
  birthday?: [month: number, day: number, year?: number];
  deathDate?: [month: number, day: number, year: number];
  uncertainReading?: boolean;
  gender?: { label: string };
};

export type Branch = { id: string; label: string; root: string };
export type Union = { id: string; people: [string] | [string, string]; status?: 'divorced' | 'remarried' };
export type Family = {
  root: string;
  people: Record<string, Person>;
  branches: Branch[];
  unions: Union[];
  childrenByUnion: Record<string, string[]>;
};

export type Lineage = {
  personId: string;
  households: { union: Union; children: Lineage[] }[];
};

export type ChartFocus = { branchId?: string; personId?: string; relationship?: RelationshipPath };

export function personName(person: Person) {
  const parts = [person.surname ?? person.surnameReading, person.givenName ?? person.givenReading];
  return parts.some(Boolean) ? parts.map((part) => part ?? '＿').join(' ') : 'お名前を確認中';
}

export function personReading(person: Person) {
  return [person.surnameReading, person.givenReading].filter(Boolean).join(' ');
}

export function partnershipLabel(status: Union['status']) {
  if (status === 'divorced') return '離婚';
  if (status === 'remarried') return '再婚';
  return '配偶者';
}

function searchKey(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
    .replace(/[ァ-ヶ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60));
}

function romajiSearchKey(text: string) {
  return text.toLowerCase().replace(/[^a-z]/g, '')
    .replace(/dzu|du/g, 'zu').replace(/dji|di/g, 'ji')
    .replace(/ou|([aeiou])\1/g, (_, vowel: string | undefined) => vowel ?? 'o');
}

export function searchPeople(people: Family['people'], query: string, { romaji = false } = {}) {
  const key = searchKey(query);
  if (!key) return [];
  const latin = query.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '');
  const isRomaji = romaji && /^[a-z]+$/.test(latin.replace(/[\s\p{P}]/gu, ''));
  const romanKeys = isRomaji ? [romajiSearchKey(latin), romajiSearchKey(toRomaji(toHiragana(latin)))] : [];

  return Object.entries(people).filter(([, person]) => {
    const kanji = [person.surname, person.givenName].filter(Boolean).join('');
    if ([personName(person), personReading(person), kanji].some((value) => searchKey(value).includes(key))) return true;
    if (!romanKeys.length) return false;

    const surname = toRomaji(person.surnameReading ?? '');
    const givenName = toRomaji(person.givenReading ?? '');
    return [surname + givenName, givenName + surname]
      .some((name) => romanKeys.some((romanKey) => romajiSearchKey(name).includes(romanKey)));
  });
}

export function getLineage(family: Family, personId: string): Lineage {
  return {
    personId,
    households: family.unions.filter((union) => union.people[0] === personId).map((union) => ({
      union,
      children: (family.childrenByUnion[union.id] ?? []).map((id) => getLineage(family, id)),
    })),
  };
}

export function indexFamily(family: Family) {
  const branchByPerson = new Map<string, Branch>();
  const branchSizes = new Map<string, number>();
  const generations = new Map<string, number>();
  const branchByRoot = new Map(family.branches.map((branch) => [branch.root, branch]));
  function index(lineage: Lineage, depth: number, branch?: Branch) {
    const currentBranch = branchByRoot.get(lineage.personId) ?? branch;
    const members = [lineage.personId, ...lineage.households.flatMap(({ union }) => union.people.slice(1))];
    for (const id of members) {
      generations.set(id, depth);
      if (currentBranch) branchByPerson.set(id, currentBranch);
    }
    if (currentBranch) branchSizes.set(currentBranch.id, (branchSizes.get(currentBranch.id) ?? 0) + members.length);
    for (const { children } of lineage.households) {
      children.forEach((child) => index(child, depth + 1, currentBranch));
    }
  }
  index(getLineage(family, family.root), 1);
  return { branchByPerson, branchSizes, generations, generationCount: Math.max(...generations.values()) };
}
