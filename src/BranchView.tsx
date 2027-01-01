import { Link2 } from 'lucide-react';
import { getLineage, partnershipLabel, personName, type Branch, type Family, type Lineage } from './family';
import { PersonButton } from './Profile';

type TreeProps = { family: Family; onSelect: (id: string) => void };

export function Partnership({ status }: { status?: 'divorced' | 'remarried' }) {
  const label = partnershipLabel(status);
  return (
    <span className={status ? `relationship ${status}` : 'relationship'}>
      {status ? <span>{label}</span> : <Link2 size={16} role="img" aria-label={label} />}
    </span>
  );
}

export function Ancestors({ family, onSelect }: TreeProps) {
  const root = getLineage(family, family.root);
  const household = root.households[0];
  const partnerId = household?.union.people[1];
  return (
    <section className="ancestor-line" aria-label="第1世代">
      <h2>第1世代</h2>
      <div className={partnerId ? 'couple' : undefined}>
        <PersonButton person={family.people[root.personId]} onClick={() => onSelect(root.personId)} />
        {partnerId && (
          <>
            <Partnership status={household.union.status} />
            <PersonButton person={family.people[partnerId]} onClick={() => onSelect(partnerId)} />
          </>
        )}
      </div>
    </section>
  );
}

function BranchLineage({ family, lineage, generation, onSelect }: TreeProps & { lineage: Lineage; generation: number }) {
  const person = family.people[lineage.personId];
  if (lineage.households.length === 0) {
    return <div className="person-tile"><PersonButton person={person} onClick={() => onSelect(lineage.personId)} /></div>;
  }

  return (
    <div className="lineage">
      <div className="household-list">
        {lineage.households.map(({ union, children }, index) => {
          const partnerId = union.people[1];
          const showParent = index === 0 || Boolean(partnerId);
          return (
            <div className="household" key={union.id}>
              {showParent && (
                <div className={partnerId ? 'couple' : undefined}>
                  <PersonButton person={person} onClick={() => onSelect(lineage.personId)} />
                  {partnerId && (
                    <>
                      <Partnership status={union.status} />
                      <PersonButton person={family.people[partnerId]} onClick={() => onSelect(partnerId)} />
                    </>
                  )}
                </div>
              )}
              {children.length > 0 && (
                <div className="descendants">
                  <h3>第{generation + 1}世代 <span>{showParent ? '子ども' : `${personName(person)}の子ども`}</span></h3>
                  <ul className="child-list">
                    {children.map((child) => (
                      <li key={child.personId}>
                        <BranchLineage family={family} lineage={child} generation={generation + 1} onSelect={onSelect} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BranchView({ branch, count, generation, family, onSelect }: TreeProps & {
  branch: Branch; count: number; generation: number;
}) {
  return (
    <section className="branch-sheet" aria-labelledby="branch-title">
      <div className="branch-heading">
        <div><p>第{generation}世代</p><h2 id="branch-title">{branch.label}</h2></div>
        <span className="branch-count">{count}人</span>
      </div>
      <BranchLineage family={family} lineage={getLineage(family, branch.root)} generation={generation} onSelect={onSelect} />
    </section>
  );
}
