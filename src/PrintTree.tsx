import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { birthdayDates } from './birthdays';
import { personName, personReading, type Branch, type Family, type Person } from './family';
import { layoutPrintTree, type PaperOrientation, type TreePrintSettings } from './printLayout';
import './print.css';

export type PrintSelection = TreePrintSettings & { kind: 'tree' | 'birthdays' };

export function PrintOptions({ branches, generationCount, selection, onPrint }: {
  branches: Branch[];
  generationCount: number;
  selection: PrintSelection;
  onPrint: (selection: PrintSelection) => void;
}) {
  const [draft, setDraft] = useState(selection);
  const { kind, orientation, through, branchIds, includeBirthdays } = draft;
  const allSelected = branchIds.length === branches.length;

  return (
    <section className="family-feature print-options">
      <h2 id="print-tree-title">印刷</h2>
      <form onSubmit={(event) => { event.preventDefault(); onPrint(draft); }}>
        <div className="print-fields">
          <label>
            印刷する内容
            <select value={kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as PrintSelection['kind'] })}>
              <option value="tree">家系図</option>
              <option value="birthdays">誕生日一覧（全員）</option>
            </select>
          </label>
          <label>
            用紙の向き
            <select value={orientation} onChange={(event) => setDraft({ ...draft, orientation: event.target.value as PaperOrientation })}>
              <option value="landscape">横向き</option>
              <option value="portrait">縦向き</option>
            </select>
          </label>
        </div>
        {kind === 'tree' && (
          <>
            <label className="print-generation">
              印刷する世代
              <select value={through} onChange={(event) => setDraft({ ...draft, through: Number(event.target.value) })}>
                {Array.from({ length: generationCount }, (_, index) => index + 1).map((generation) => (
                  <option key={generation} value={generation}>
                    {generation === 1 ? '第1世代のみ' : `第1〜第${generation}世代`}
                  </option>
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
          <span>A4・1枚</span>
          <button type="submit" className="button button-primary" disabled={kind === 'tree' && through > 1 && branchIds.length === 0}>
            <Printer size={17} /> 印刷・PDF保存
          </button>
        </div>
      </form>
    </section>
  );
}

function formatDate([month, day, year]: NonNullable<Person['birthday']>) {
  return year === undefined ? `${month}/${day}` : `${year}/${month}/${day}`;
}

function PrintChart({ family, chart, includeBirthdays }: {
  family: Family;
  chart: ReturnType<typeof layoutPrintTree>;
  includeBirthdays: boolean;
}) {
  const { width, height, columns, cards, paths, cardWidth } = chart;
  return (
    <div className="print-diagram" style={{ width, height }}>
      {columns.map(({ x, width: columnWidth }, index) => (
        <div key={index} className="print-column-title" style={{ left: x, width: columnWidth }}>第{index + 1}世代</div>
      ))}
      <svg className="print-connectors" width={width} height={height} aria-hidden="true">
        {paths.map((path, index) => <path key={index} d={path} />)}
      </svg>
      {cards.map(({ personId, x, y, height: cardHeight, partner }) => {
        const person = family.people[personId];
        const reading = personReading(person).replace(/\s/g, '');
        return (
          <div className={partner ? 'print-person print-partner' : 'print-person'} data-person-id={personId}
            key={`${personId}-${x}-${y}`} style={{ left: x, top: y, width: cardWidth, height: cardHeight }}>
            {reading && <small className="print-reading">{reading}</small>}
            <strong>{personName(person)}</strong>
            {includeBirthdays && person.birthday && <small className="print-birth-date">{formatDate(person.birthday)}</small>}
            {includeBirthdays && person.deathDate && <small className="print-death-date">命日 {formatDate(person.deathDate)}</small>}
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

const pageMargin = 7;

export const PrintableDocument = memo(function PrintableDocument({ family, selection }: { family: Family; selection: PrintSelection }) {
  const sheet = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const { kind, orientation, includeBirthdays } = selection;
  const [paperWidth, paperHeight] = orientation === 'landscape' ? [297, 210] : [210, 297];
  const chart = useMemo(() => kind === 'tree' ? layoutPrintTree(family, selection) : undefined, [family, kind, selection]);

  useLayoutEffect(() => {
    function fitToPage() {
      if (!sheet.current || !content.current) return;
      const { clientWidth, clientHeight } = sheet.current;
      const { scrollWidth, scrollHeight } = content.current;
      const scale = Math.min(1, clientWidth / scrollWidth, clientHeight / scrollHeight);
      const inset = Math.max(0, (clientWidth - scrollWidth * scale) / 2);
      content.current.style.transform = `translateX(${inset}px) scale(${scale})`;
    }

    fitToPage();
    window.addEventListener('beforeprint', fitToPage);
    return () => window.removeEventListener('beforeprint', fitToPage);
  }, [family, selection]);

  const count = chart ? new Set(chart.cards.map(({ personId }) => personId)).size : Object.keys(family.people).length;
  return (
    <div className="print-document" data-orientation={orientation}>
      <style media="print">{`@page { size: A4 ${orientation}; margin: ${pageMargin}mm; }`}</style>
      <article className="print-sheet" ref={sheet}
        style={{ width: `${paperWidth - pageMargin * 2}mm`, height: `${paperHeight - pageMargin * 2 - 0.5}mm` }}>
        <div className="print-sheet-content" ref={content} style={chart ? { minWidth: chart.width } : undefined}>
          <header className="print-heading">
            <h1>{chart ? '中山家家系図' : '中山家 誕生日一覧'}</h1>
            <p>{chart && <span>{chart.columns.length}世代</span>}{count}人</p>
          </header>
          {chart ? <PrintChart family={family} chart={chart} includeBirthdays={includeBirthdays} /> : <BirthdayList family={family} />}
        </div>
      </article>
    </div>
  );
});
