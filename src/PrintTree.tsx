import { memo, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Printer } from 'lucide-react';
import { birthdayDates } from './birthdays';
import { personName, personReading, type Branch, type Family, type Person } from './family';
import { layoutPrintTree, printPaper, type TreeWriting, type TreePrintSettings } from './printLayout';
import './print.css';

export type PrintSelection = TreePrintSettings & { kind: 'tree' | 'birthdays' };

const generationRanges = [[1, 4], [1, 3], [1, 2], [2, 4]] as const;

function generationLabel(from: number, through: number) {
  return from === through ? `第${from}世代` : `第${from}〜第${through}世代`;
}

export function PrintOptions({ branches, generationCount, selection, opensPdf, onPrint }: {
  branches: Branch[];
  generationCount: number;
  selection: PrintSelection;
  opensPdf: boolean;
  onPrint: (selection: PrintSelection) => string | void;
}) {
  const [draft, setDraft] = useState(selection);
  const [preview, setPreview] = useState<{ selection: PrintSelection; url: string }>();
  const [printFailed, setPrintFailed] = useState(false);
  const { kind, writing, from, through, branchIds, includeBirthdays } = draft;
  const allSelected = branchIds.length === branches.length;
  const availableRanges = generationRanges.filter(([, end]) => end <= generationCount);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPrintFailed(false);
    try {
      const url = onPrint(draft);
      if (url) {
        setPreview({ selection: draft, url });
        window.open(url, '_blank', 'noopener');
      }
    } catch {
      setPrintFailed(true);
    }
  }

  return (
    <section className="family-feature print-options">
      <h2 id="print-tree-title">印刷</h2>
      <form onSubmit={submit}>
        <div className="print-fields">
          <label>
            印刷する内容
            <select value={kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as PrintSelection['kind'] })}>
              <option value="tree">家系図</option>
              <option value="birthdays">誕生日一覧（全員）</option>
            </select>
          </label>
          {kind === 'tree' && (
            <label>
              名前の書き方
              <select value={writing} onChange={(event) => setDraft({ ...draft, writing: event.target.value as TreeWriting })}>
                <option value="vertical">縦書き</option>
                <option value="horizontal">横書き</option>
              </select>
            </label>
          )}
        </div>
        {kind === 'tree' && (
          <>
            <label className="print-generation">
              印刷する世代
              <select value={`${from}-${through}`} onChange={(event) => {
                const [start, end] = event.target.value.split('-').map(Number);
                setDraft({ ...draft, from: start, through: end });
              }}>
                {(availableRanges.length ? availableRanges : [[1, generationCount]]).map(([start, end]) => (
                  <option key={`${start}-${end}`} value={`${start}-${end}`}>{generationLabel(start, end)}</option>
                ))}
              </select>
            </label>
            {through > 1 && (
              <fieldset className="print-branch-options">
                <legend>印刷する家族</legend>
                <button type="button" className="button button-outline"
                  onClick={() => setDraft({ ...draft, branchIds: allSelected ? [] : branches.map(({ id }) => id) })}>
                  {allSelected ? 'すべて解除' : 'すべて選ぶ'}
                </button>
                {branches.map((branch) => (
                  <label key={branch.id} className="print-checkbox">
                    <input type="checkbox" checked={branchIds.includes(branch.id)} onChange={(event) => {
                      const checked = event.target.checked;
                      setDraft((current) => ({
                        ...current,
                        branchIds: checked ? [...current.branchIds, branch.id] : current.branchIds.filter((id) => id !== branch.id),
                      }));
                    }} />
                    <span>{branch.label}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <label className="print-checkbox">
              <input type="checkbox" checked={includeBirthdays}
                onChange={(event) => setDraft({ ...draft, includeBirthdays: event.target.checked })} />
              誕生日を載せる
            </label>
          </>
        )}
        <div className="print-actions">
          <span>A4 横向き・1枚</span>
          <button type="submit" className="button button-primary" disabled={kind === 'tree' && through > 1 && branchIds.length === 0}>
            <Printer size={17} /> {opensPdf ? '印刷用PDFを開く' : '印刷・PDF保存'}
          </button>
        </div>
        {opensPdf && <p className="print-note">PDFを開き、共有メニューから「プリント」を選びます。</p>}
        {printFailed && <p className="form-error" role="alert">印刷の準備ができませんでした。もう一度お試しください。</p>}
        {!printFailed && preview?.selection === draft && (
          <a className="button button-outline" href={preview.url} target="_blank" rel="noopener">PDFを開き直す</a>
        )}
      </form>
    </section>
  );
}

function formatDate([month, day, year]: NonNullable<Person['birthday']>) {
  return year === undefined ? `${month}/${day}` : `${year}/${month}/${day}`;
}

function PrintDate({ date, vertical, death }: { date: NonNullable<Person['birthday']>; vertical?: boolean; death?: boolean }) {
  const [month, day, year] = date;
  return (
    <small className={death ? 'print-death-date' : 'print-birth-date'}>
      {vertical ? (
        <>
          {death && <span>命日</span>}
          {year !== undefined && <span>{year}</span>}
          <span>{month}/{day}</span>
        </>
      ) : `${death ? '命日 ' : ''}${formatDate(date)}`}
    </small>
  );
}

function PrintChart({ family, chart, includeBirthdays }: {
  family: Family;
  chart: ReturnType<typeof layoutPrintTree>;
  includeBirthdays: boolean;
}) {
  const { width, height, generations, cards, paths, topDown } = chart;
  return (
    <div className={topDown ? 'print-diagram print-diagram-top-down' : 'print-diagram'} style={{ width, height }}>
      {generations.map(({ generation, x, y, width: labelWidth }) => (
        <div key={generation} className="print-column-title" style={{ left: x, top: y, width: labelWidth }}>第{generation}世代</div>
      ))}
      <svg className="print-connectors" width={width} height={height} aria-hidden="true">
        {paths.map((path, index) => <path key={index} d={path} />)}
      </svg>
      {cards.map(({ personId, x, y, width: cardWidth, height: cardHeight, partner, vertical }) => {
        const person = family.people[personId];
        const reading = personReading(person).replace(/\s/g, '');
        const name = personName(person);
        const label = (
          <>
            {reading && <small className="print-reading">{reading}</small>}
            <strong>{vertical ? name.replace(/\s/g, '') : name}</strong>
          </>
        );
        const classes = ['print-person', partner && 'print-partner', vertical && 'print-vertical-card',
          topDown && !vertical && 'print-founder-card'].filter(Boolean).join(' ');
        return (
          <div className={classes} data-person-id={personId}
            key={`${personId}-${x}-${y}`} style={{ left: x, top: y, width: cardWidth, height: cardHeight }}>
            {vertical ? <div className="print-vertical-name">{label}</div> : label}
            {includeBirthdays && person.birthday && <PrintDate date={person.birthday} vertical={vertical} />}
            {includeBirthdays && person.deathDate && <PrintDate date={person.deathDate} vertical={vertical} death />}
          </div>
        );
      })}
    </div>
  );
}

function BirthdayList({ family }: { family: Family }) {
  const birthdays = birthdayDates(family.people).sort((a, b) => a.month - b.month || a.day - b.day
    || (family.people[a.id].birthday?.[2] ?? 9999) - (family.people[b.id].birthday?.[2] ?? 9999));
  const dated = new Set(birthdays.map(({ id }) => id));
  const undated = Object.keys(family.people).filter((id) => !dated.has(id));

  return (
    <div className="print-months">
      {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
        <section className="print-month" key={month}>
          <h2>{month}月</h2>
          <ul>
            {birthdays.filter((entry) => entry.month === month).map(({ id, day }) => (
              <li data-person-id={id} key={id}>
                <span className="print-day">{day}日</span>
                <strong>{personName(family.people[id])}</strong>
                <span className="print-year">{family.people[id].birthday?.[2]}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {undated.length > 0 && (
        <section className="print-month">
          <h2>日付未登録</h2>
          <ul>{undated.map((id) => <li data-person-id={id} key={id}><strong>{personName(family.people[id])}</strong></li>)}</ul>
        </section>
      )}
    </div>
  );
}

const { width: paperWidth, height: paperHeight, margin: pageMargin } = printPaper;

export const PrintableDocument = memo(function PrintableDocument({ family, selection, sheet }: {
  family: Family;
  selection: PrintSelection;
  sheet: RefObject<HTMLElement | null>;
}) {
  const content = useRef<HTMLDivElement>(null);
  const { kind, includeBirthdays } = selection;
  const chart = useMemo(() => kind === 'tree' ? layoutPrintTree(family, selection) : undefined, [family, kind, selection]);

  useLayoutEffect(() => {
    function fitToPage() {
      if (!sheet.current || !content.current) return;
      const { width, height } = sheet.current.getBoundingClientRect();
      const { scrollWidth, scrollHeight } = content.current;
      const scale = Math.min(1, width / scrollWidth, height / scrollHeight);
      const inset = Math.max(0, (width - scrollWidth * scale) / 2);
      content.current.style.transform = `translateX(${inset}px) scale(${scale})`;
    }

    fitToPage();
    window.addEventListener('beforeprint', fitToPage);
    return () => window.removeEventListener('beforeprint', fitToPage);
  }, [family, selection, sheet]);

  const count = chart ? new Set(chart.cards.map(({ personId }) => personId)).size : Object.keys(family.people).length;
  return (
    <div className="print-document">
      <style media="print">{`@page { size: A4 landscape; margin: ${pageMargin}mm; }`}</style>
      <article className="print-sheet" ref={sheet}
        style={{ width: `${paperWidth - pageMargin * 2}mm`, height: `${paperHeight - pageMargin * 2 - 0.5}mm` }}>
        <div className="print-sheet-content" ref={content} style={chart ? { minWidth: chart.width } : undefined}>
          <header className="print-heading">
            <h1>{chart ? '中山家家系図' : '中山家 誕生日一覧'}</h1>
            <p>{chart && <span>{generationLabel(selection.from, selection.from + chart.generations.length - 1)}</span>}{count}人</p>
          </header>
          {chart ? <PrintChart family={family} chart={chart} includeBirthdays={includeBirthdays} /> : <BirthdayList family={family} />}
        </div>
      </article>
    </div>
  );
});
