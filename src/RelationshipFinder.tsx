import { useMemo, useState } from 'react';
import { ArrowDown, Network } from 'lucide-react';
import { personName, type Family } from './family';
import { PersonPicker } from './PersonPicker';
import { findRelationship, stepLabel, type RelationshipPath } from './relationships';

export function RelationshipFinder({ family, start, end, onLocate }: {
  family: Family;
  start?: string;
  end?: string;
  onLocate: (path: RelationshipPath) => void;
}) {
  const [first, setFirst] = useState<string | null>(start ?? null);
  const [second, setSecond] = useState<string | null>(end ?? null);
  const path = useMemo(() => first && second ? findRelationship(family, first, second) : null, [family, first, second]);

  return (
    <section className="family-feature">
      <h2 id="relationship-title">続柄を調べる</h2>
      <div className="relationship-pickers">
        <PersonPicker people={family.people} label="起点となる人" selected={first} omit={second} onSelect={setFirst} />
        <PersonPicker people={family.people} label="続柄を知りたい人" selected={second} omit={first} onSelect={setSecond} />
      </div>
      {path && (
        <section className="relationship-result" aria-labelledby="relationship-result-title">
          <p role="status">上の人から見た下の人の続柄</p>
          <h3 id="relationship-result-title">{path.label}</h3>
          <ol className="kinship-path" aria-label="家族のつながり">
            {path.people.map((id, index) => (
              <li key={id}>
                {index > 0 && <span className="kinship-step"><ArrowDown size={15} aria-hidden="true" /> {stepLabel(path.steps[index - 1], family.people[id])}</span>}
                <span className="kinship-person">{personName(family.people[id])}</span>
              </li>
            ))}
          </ol>
          <button type="button" className="button button-primary" onClick={() => onLocate(path)}>
            <Network size={17} /> 家系図でつながりを見る
          </button>
        </section>
      )}
      {first && second && !path && <p role="status">登録されているつながりが見つかりませんでした。</p>}
    </section>
  );
}
