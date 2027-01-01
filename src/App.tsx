import { lazy, Suspense, useCallback, useMemo, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronRight, GitBranch, ListTree, Network, Printer, Search, UserRound, X } from 'lucide-react';
import { BirthdayCalendar } from './BirthdayCalendar';
import { Ancestors, BranchView } from './BranchView';
import { CorrectionAction, CorrectionForm, Dialog, Profile } from './Profile';
import { PrintableDocument, PrintOptions, type PrintSelection } from './PrintTree';
import { RelationshipFinder } from './RelationshipFinder';
import { SelfView } from './SelfView';
import { indexFamily, personName, personReading, searchPeople, type Branch, type ChartFocus, type Family } from './family';
import { useSearchPanel } from './useSearchPanel';

const Overview = lazy(() => import('./Overview'));
const selfViewKey = 'familytree.self';
type View = 'branches' | 'overview';
type Overlay =
  | { type: 'profile'; personId: string }
  | { type: 'correction'; personId: string | null }
  | { type: 'relationship'; start?: string; end?: string }
  | { type: 'birthdays' }
  | { type: 'self' }
  | { type: 'print' };

function FamilySearch({ family, branchByPerson, onSelect }: {
  family: Family;
  branchByPerson: Map<string, Branch>;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const { panel, open, setOpen } = useSearchPanel<HTMLFormElement>(select);
  const matches = searchPeople(family.people, query, { romaji: true });
  const showResults = open && query.trim().length > 0;

  function select(id: string) {
    setOpen(false);
    setQuery('');
    onSelect(id);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (matches.length) select(matches[0][0]);
  }

  return (
    <form ref={panel} className="family-search" role="search" onSubmit={submit}
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}>
      <div className="search-input">
        <Search size={20} />
        <input type="search" value={query} aria-label="家族を検索" placeholder="名前・かな・ローマ字で検索"
          onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setOpen(true); }} />
        {query.length > 0 && <button type="button" className="icon-button" aria-label="検索語を消す"
          onClick={() => setQuery('')}><X size={17} /></button>}
      </div>
      {showResults && (
        <div className="search-results">
          <p role="status">{matches.length ? `${matches.length}人が見つかりました` : '見つかりませんでした。'}</p>
          {matches.length > 0 && (
            <ul aria-label="検索結果">
              {matches.map(([id, person]) => (
                <li key={id}>
                  <button type="button" data-search-result={id} onClick={() => select(id)}>
                    <span><strong>{personName(person)}</strong><small>{personReading(person)}</small></span>
                    <span className="search-branch">{branchByPerson.get(id)?.label ?? '第1世代'}</span>
                    <ChevronRight size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}

export function App({ family }: { family: Family }) {
  const { branchByPerson, branchSizes, generations, generationCount } = useMemo(() => indexFamily(family), [family]);
  const [selfId, setSelfId] = useState<string | null>(() => {
    try {
      const id = localStorage.getItem(selfViewKey);
      return id && Object.hasOwn(family.people, id) ? id : null;
    } catch {
      return null;
    }
  });
  const selfBranch = selfId ? branchByPerson.get(selfId) : undefined;
  const [branchId, setBranchId] = useState(selfBranch?.id ?? family.branches[0].id);
  const [view, setView] = useState<View>('overview');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [printSelection, setPrintSelection] = useState<PrintSelection>(() => ({
    kind: 'tree',
    orientation: 'landscape',
    branchIds: family.branches.map(({ id }) => id),
    through: generationCount,
    includeBirthdays: false,
  }));
  const [chartFocus, setChartFocus] = useState<ChartFocus>(() => {
    if (selfBranch) return { branchId: selfBranch.id };
    return selfId ? { personId: selfId } : {};
  });
  const branch = family.branches.find((item) => item.id === branchId)!;
  const count = Object.keys(family.people).length;
  const selfRelationship = selfId && overlay?.type === 'profile' && selfId !== overlay.personId ? selfId : undefined;

  function chooseBranch(id: string) {
    setBranchId(id);
    setChartFocus({ branchId: id });
  }

  const openPerson = useCallback((id: string) => {
    const personBranch = branchByPerson.get(id);
    if (personBranch) setBranchId(personBranch.id);
    setOverlay({ type: 'profile', personId: id });
  }, [branchByPerson]);

  function goToTree() {
    setOverlay(null);
    requestAnimationFrame(() => document.getElementById('tree-workspace')?.scrollIntoView({ block: 'start' }));
  }

  function showChart(focus: ChartFocus) {
    setChartFocus(focus);
    setView('overview');
    goToTree();
  }

  function printFamily(selection: PrintSelection) {
    // Commit the selected sheet before opening the browser's print dialog.
    flushSync(() => {
      setPrintSelection(selection);
      setOverlay(null);
    });
    window.print();
  }

  function chooseSelf(id: string | null) {
    setSelfId(id);
    try {
      if (id) localStorage.setItem(selfViewKey, id);
      else localStorage.removeItem(selfViewKey);
    } catch {
      // The selection still works for this visit when browser storage is unavailable.
    }

    if (!id) {
      setOverlay(null);
      return;
    }

    const home = branchByPerson.get(id);
    if (home) {
      setBranchId(home.id);
      setView('branches');
      goToTree();
    } else {
      showChart({ personId: id });
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="container header-content">
          <div className="brand"><span className="brand-seal" aria-hidden="true">中山</span><span>家族の記録</span></div>
          <CorrectionAction className="header-correction" onOpen={() => setOverlay({ type: 'correction', personId: null })} />
        </div>
      </header>
      <main className="container main-content">
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-heading">
            <p className="family-total">{generationCount}世代 <span aria-hidden="true">・</span> {count}人</p>
            <h1 id="page-title"><span>中山家の</span><strong>家系図</strong></h1>
          </div>
          <FamilySearch family={family} branchByPerson={branchByPerson} onSelect={openPerson} />
          <figure className="hero-art">
            <div className="hero-artwork"><img src={`${import.meta.env.BASE_URL}art/ink-plum-and-bamboo.jpg`} alt="" width="281" height="625" fetchPriority="high" /></div>
          </figure>
        </section>

        <Ancestors family={family} onSelect={openPerson} />
        <div className="family-tools" role="group" aria-label="家族の記録を調べる">
          <button type="button" className="button button-outline" onClick={() => setOverlay({ type: 'relationship', start: selfId ?? undefined })}>
            <GitBranch size={17} /> 続柄を調べる
          </button>
          <button type="button" className="button button-outline" onClick={() => setOverlay({ type: 'birthdays' })}>
            <CalendarDays size={17} /> 誕生日カレンダー
          </button>
          <button type="button" className="button button-outline self-tool" onClick={() => setOverlay({ type: 'self' })}>
            <UserRound size={17} /> 自分から見る
          </button>
          <button type="button" className="button button-outline" onClick={() => setOverlay({ type: 'print' })}>
            <Printer size={17} /> 印刷
          </button>
        </div>

        <section id="tree-workspace" className="workspace" aria-labelledby="workspace-title">
          <div className="workspace-toolbar">
            <h2 id="workspace-title">家族をたどる</h2>
            <div className="view-switch" role="group" aria-label="表示方法">
              <button type="button" aria-pressed={view === 'branches'} onClick={() => setView('branches')}>
                <ListTree size={16} /> 枝ごと
              </button>
              <button type="button" aria-pressed={view === 'overview'} onClick={() => {
                setChartFocus({});
                setView('overview');
              }}>
                <Network size={16} /> 全体図
              </button>
            </div>
          </div>
          <div className="workspace-grid">
            <aside className="branch-sidebar" aria-labelledby="branch-sidebar-title">
              <h3 id="branch-sidebar-title">第2世代の枝</h3>
              <nav aria-label="家族の枝">
                {family.branches.map((item) => (
                  <button key={item.id} type="button" aria-current={item.id === branchId ? 'true' : undefined}
                    className="branch-option" onClick={() => chooseBranch(item.id)}>
                    <span>{item.label}</span><ChevronRight size={15} />
                  </button>
                ))}
              </nav>
            </aside>
            <div className="mobile-branch-picker">
              <label htmlFor="branch-picker">第2世代の枝</label>
              <div><select id="branch-picker" value={branchId} onChange={(event) => chooseBranch(event.target.value)}>
                {family.branches.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select><ChevronDown size={17} aria-hidden="true" /></div>
            </div>
            <div className="tree-content">
              {view === 'branches'
                ? <BranchView branch={branch} count={branchSizes.get(branchId) ?? 0}
                    generation={generations.get(branch.root) ?? 2} family={family} onSelect={openPerson} />
                : <Suspense fallback={<p className="chart-loading" role="status">全体図を読み込んでいます…</p>}>
                    <Overview family={family} branchId={branchId} focus={chartFocus} onFocusChange={setChartFocus} onSelect={openPerson} />
                  </Suspense>}
            </div>
          </div>
        </section>
      </main>
      {overlay?.type === 'profile' && (
        <Dialog titleId="profile-title" onClose={() => setOverlay(null)}>
          <Profile family={family} personId={overlay.personId} generation={generations.get(overlay.personId)}
            onSelect={openPerson}
            onLocate={() => showChart({ personId: overlay.personId, branchId: branchByPerson.get(overlay.personId)?.id })}
            relateToSelf={Boolean(selfRelationship)}
            onRelate={() => setOverlay(selfRelationship
              ? { type: 'relationship', start: selfRelationship, end: overlay.personId }
              : { type: 'relationship', start: overlay.personId })}
            onCorrect={() => setOverlay({ type: 'correction', personId: overlay.personId })} />
        </Dialog>
      )}
      {overlay?.type === 'relationship' && (
        <Dialog titleId="relationship-title" onClose={() => setOverlay(null)}>
          <RelationshipFinder family={family} start={overlay.start} end={overlay.end} onLocate={(relationship) => showChart({ relationship })} />
        </Dialog>
      )}
      {overlay?.type === 'self' && (
        <Dialog titleId="self-view-title" onClose={() => setOverlay(null)}>
          <SelfView people={family.people} current={selfId} onSave={chooseSelf} />
        </Dialog>
      )}
      {overlay?.type === 'print' && (
        <Dialog titleId="print-tree-title" onClose={() => setOverlay(null)}>
          <PrintOptions branches={family.branches} generationCount={generationCount} selection={printSelection} onPrint={printFamily} />
        </Dialog>
      )}
      {overlay?.type === 'birthdays' && (
        <Dialog titleId="birthdays-title" onClose={() => setOverlay(null)}>
          <BirthdayCalendar family={family} onSelect={openPerson} />
        </Dialog>
      )}
      {import.meta.env.MODE !== 'pages' && overlay?.type === 'correction' && (
        <Dialog titleId="correction-title" onClose={() => setOverlay(null)}>
          <CorrectionForm
            person={overlay.personId ? family.people[overlay.personId] : undefined}
            personId={overlay.personId} onClose={() => setOverlay(null)} />
        </Dialog>
      )}
      <PrintableDocument family={family} selection={printSelection} />
    </>
  );
}
