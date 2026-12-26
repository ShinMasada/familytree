export type Person = {
  surname: string | null;
  givenName: string | null;
  surnameReading: string | null;
  givenReading: string | null;
  birthday?: [month: number, day: number];
  uncertainReading?: boolean;
};

export type Branch = { id: string; label: string; root: string };
export type Union = { id: string; people: [string, string]; status?: 'divorced' | 'remarried' };
export type Family = {
  root: string;
  people: Record<string, Person>;
  branches: Branch[];
  unions: Union[];
  childrenByUnion: Record<string, string[]>;
};

export type Lineage = {
  personId: string;
  households: { union: Union; partnerId: string; children: Lineage[] }[];
};

export type ChartFocus = { branchId?: string; personId?: string };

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

export function searchPeople(people: Family['people'], query: string) {
  const key = searchKey(query);
  if (!key) return [];
  return Object.entries(people).filter(([, person]) => {
    const kanji = [person.surname, person.givenName].filter(Boolean).join('');
    return [personName(person), personReading(person), kanji].some((value) => searchKey(value).includes(key));
  });
}

export function getLineage(family: Family, personId: string): Lineage {
  return {
    personId,
    households: family.unions.filter((union) => union.people[0] === personId).map((union) => ({
      union,
      partnerId: union.people[1],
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
    const members = [lineage.personId, ...lineage.households.map(({ partnerId }) => partnerId)];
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
