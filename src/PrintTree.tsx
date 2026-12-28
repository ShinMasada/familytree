import { memo, useState, type CSSProperties } from 'react';
import { Printer } from 'lucide-react';
import { getLineage, partnershipLabel, personName, personReading, type Branch, type Family, type Lineage, type Person } from './family';
import './print.css';

export type PrintSelection = { branchIds: string[]; through: number };

export function PrintOptions({ branches, generationCount, selection, onPrint }: {
  branches: Branch[];
  generationCount: number;
  selection: PrintSelection;
  onPrint: (selection: PrintSelection) => void;
}) {
  const [through, setThrough] = useState(selection.through);
  const [branchIds, setBranchIds] = useState(selection.branchIds);
  const allSelected = branchIds.length === branches.length;

  return (
    <section className="family-feature print-options">
      <h2 id="print-tree-title">印刷用の家系図</h2>
      <p>A4横向き。印刷画面からPDFにも保存できます。</p>
      <label className="print-generation">
        印刷する世代
        <select value={through} onChange={(event) => setThrough(Number(event.target.value))}>
          {Array.from({ length: generationCount }, (_, index) => index + 1).map((generation) => (
            <option key={generation} value={generation}>
              {generation === 1 ? '第1世代のみ' : `第1〜第${generation}世代`}
            </option>
          ))}
        </select>
      </label>
      {through > 1 && (
        <fieldset className="print-branch-options">
          <legend>印刷する枝</legend>
          <button type="button" className="button button-outline"
            onClick={() => setBranchIds(allSelected ? [] : branches.map(({ id }) => id))}>
            {allSelected ? 'すべて解除' : 'すべて選ぶ'}
          </button>
          {branches.map((branch) => (
            <label key={branch.id}>
              <input type="checkbox" checked={branchIds.includes(branch.id)} onChange={(event) => {
                const checked = event.target.checked;
                setBranchIds((current) => checked ? [...current, branch.id] : current.filter((id) => id !== branch.id));
              }} />
              <span>{branch.label}</span>
            </label>
          ))}
        </fieldset>
      )}
      <button type="button" className="button button-primary" disabled={through > 1 && branchIds.length === 0}
        onClick={() => onPrint({ branchIds, through })}>
        <Printer size={17} /> 印刷・PDF保存
      </button>
    </section>
  );
}

function PrintName({ person, id }: { person: Person; id: string }) {
  const reading = personReading(person);
  return (
    <span className="print-person" data-person-id={id}>
      <strong>{personName(person)}</strong>
      {reading && <small>{reading}{person.uncertainReading ? '？' : ''}</small>}
    </span>
  );
}

type Household = Lineage['households'][number];

function PrintNames({ family, personId, household }: { family: Family; personId: string; household?: Household }) {
  const partner = household?.union.people[1];
  const status = household?.union.status;
  return (
    <div className="print-names">
      <PrintName person={family.people[personId]} id={personId} />
      {partner && (
        <>
          <span className="print-partnership">{status ? partnershipLabel(status) : <span aria-hidden="true">・</span>}</span>
          <PrintName person={family.people[partner]} id={partner} />
        </>
      )}
    </div>
  );
}

function PrintFamily({ family, unit, generation, through }: { family: Family; unit: Lineage; generation: number; through: number }) {
  if (unit.households.length === 0) return <PrintNames family={family} personId={unit.personId} />;
  return (
    <div className="print-households">
      {unit.households.map((household) => (
        <div className="print-household" key={household.union.id}>
          <PrintNames family={family} personId={unit.personId} household={household} />
          {generation < through && household.children.length > 0 && (
            <div className="print-descendants">
              <p>子ども</p>
              <ul>
                {household.children.map((child) => (
                  <li key={child.personId}>
                    <PrintFamily family={family} unit={child} generation={generation + 1} through={through} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function PrintGroup({ family, personId, household, children, generation, through }: {
  family: Family;
  personId: string;
  household?: Household;
  children: Lineage[];
  generation: number;
  through: number;
}) {
  const hasChildren = children.length > 0;
  return (
    <div className="print-group">
      <div className={hasChildren ? 'print-parent print-connected' : 'print-parent'}>
        <PrintNames family={family} personId={personId} household={household} />
      </div>
      {hasChildren && (
        <ul className="print-children-grid" style={{ '--columns': children.length } as CSSProperties}>
          {children.map((child) => (
            <li className="print-family-card" key={child.personId}>
              <PrintFamily family={family} unit={child} generation={generation + 1} through={through} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const householdsPerPage = 3;

export const PrintableTree = memo(function PrintableTree({ family, selection }: { family: Family; selection: PrintSelection }) {
  const { branchIds, through } = selection;
  const chosen = through > 1 ? family.branches.filter(({ id }) => branchIds.includes(id)) : [];
  const selectedRoots = new Set(chosen.map(({ root }) => root));
  const root = getLineage(family, family.root);
  const overview = root.households.map((household) => ({
    household, children: household.children.filter((child) => selectedRoots.has(child.personId)),
  })).filter(({ children }) => chosen.length === 0 || children.length > 0);
  const details = through > 2 ? chosen.flatMap((branch) => getLineage(family, branch.root).households.flatMap((household) =>
    Array.from({ length: Math.ceil(household.children.length / householdsPerPage) }, (_, index) => ({
      branch, household, children: household.children.slice(index * householdsPerPage, (index + 1) * householdsPerPage),
    })))) : [];
  const pageCount = details.length + 1;

  return (
    <div className="print-document">
      <article className="print-sheet print-overview">
        <header className="print-heading">
          <h1>中山家の家系図</h1>
          <p>{chosen.length > 0 ? '第1〜第2世代のつながり' : '第1世代'}</p>
        </header>
        {overview.length > 0 ? overview.map(({ household, children }) => (
          <PrintGroup key={household.union.id} family={family} personId={root.personId} household={household}
            children={children} generation={1} through={2} />
        )) : <PrintGroup family={family} personId={root.personId} children={[]} generation={1} through={1} />}
        <footer className="print-page-number">1 / {pageCount}</footer>
      </article>
      {details.map(({ branch, household, children }, index) => (
        <article key={`${household.union.id}-${children[0].personId}`} className="print-sheet print-detail">
          <header className="print-heading">
            <h2>{branch.label}</h2>
            <p>第2〜第{through}世代</p>
          </header>
          <PrintGroup family={family} personId={branch.root} household={household} children={children} generation={2} through={through} />
          <footer className="print-page-number">{index + 2} / {pageCount}</footer>
        </article>
      ))}
    </div>
  );
});
