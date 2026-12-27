import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, CalendarDays, Check, ChevronRight, GitBranch, PencilLine, UserRound, X } from 'lucide-react';
import { personName, personReading, type Family, type Person } from './family';

export function PersonMark({ person }: { person: Person }) {
  const initial = (person.givenName ?? person.givenReading ?? person.surname)?.[0];
  return <span className="person-mark" aria-hidden="true">{initial ?? <UserRound size={15} />}</span>;
}

export function PersonButton({ person, onClick, highlight }: {
  person: Person;
  onClick: () => void;
  highlight?: 'path' | 'endpoint';
}) {
  return (
    <button className="person-button nodrag" type="button" data-highlight={highlight} onClick={onClick}>
      <span className="person-label">
        <span className="person-name">{personName(person)}</span>
        {personReading(person) && <span className="person-reading">{personReading(person)}{person.uncertainReading && '？'}</span>}
      </span>
    </button>
  );
}

export function Dialog({ titleId, onClose, children }: {
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog ref={dialog} className="drawer" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="drawer-content">
        <button type="button" className="icon-button drawer-close" aria-label="閉じる" onClick={onClose}><X size={22} /></button>
        {children}
      </div>
    </dialog>
  );
}

export function Profile({ family, personId, generation, onSelect, onLocate, onRelate, onCorrect }: {
  family: Family;
  personId: string;
  generation?: number;
  onSelect: (id: string) => void;
  onLocate: () => void;
  onRelate: () => void;
  onCorrect: () => void;
}) {
  const person = family.people[personId];
  const [birthMonth, birthDay, birthYear] = person.birthday ?? [];
  const parents = [...new Set(family.unions
    .filter((union) => family.childrenByUnion[union.id]?.includes(personId))
    .flatMap((union) => union.people))];
  const unions = family.unions.filter((union) => union.people.includes(personId));

  function relative(id: string) {
    return (
      <button type="button" className="relative-link" key={id} onClick={() => onSelect(id)}>
        <PersonMark person={family.people[id]} />
        <span>{personName(family.people[id])}</span>
        <ChevronRight size={16} />
      </button>
    );
  }

  return (
    <>
      <div className="profile-heading">
        <PersonMark person={person} />
        {generation && <p className="profile-generation">第{generation}世代</p>}<h2 id="profile-title">{personName(person)}</h2>
        <div className="profile-reading">{personReading(person)}{person.uncertainReading && '？'}</div>
      </div>
      <dl className="profile-facts">
        <div>
          <dt><CalendarDays size={16} /> 誕生日</dt>
          <dd>{person.birthday ? `${birthYear ? `${birthYear}年` : ''}${birthMonth}月${birthDay}日` : '確認中'}</dd>
        </div>
        {(!person.surname || !person.givenName || person.uncertainReading) && (
          <div><dt>確認中の項目</dt><dd>{[
            !person.surname && '名字',
            !person.givenName && '名前',
            person.uncertainReading && 'よみがな',
          ].filter(Boolean).join('・')}</dd></div>
        )}
      </dl>
      {parents.length > 0 && <section className="profile-relatives"><h3>親</h3>{parents.map(relative)}</section>}
      {unions.map((union) => {
        const children = family.childrenByUnion[union.id] ?? [];
        const partnerId = union.people.find((id) => id !== personId);
        return (
          <section className="profile-relatives" key={union.id}>
            {partnerId && (
              <>
                <h3>{union.status === 'divorced' ? '元配偶者' : union.status === 'remarried' ? '配偶者（再婚）' : '配偶者'}</h3>
                {relative(partnerId)}
              </>
            )}
            {children.length > 0 && <><h3>子ども</h3>{children.map(relative)}</>}
          </section>
        );
      })}
      <div className="profile-actions">
        <button type="button" className="button button-primary" onClick={onLocate}>全体図で見る <ArrowUpRight size={17} /></button>
        <button type="button" className="button button-outline" onClick={onRelate}><GitBranch size={16} /> 続柄を調べる</button>
        <CorrectionAction onOpen={onCorrect} />
      </div>
    </>
  );
}

export function CorrectionAction({ onOpen, className }: { onOpen: () => void; className?: string }) {
  const classes = ['button', 'button-outline', className].filter(Boolean).join(' ');
  const label = <><PencilLine size={16} /> 修正を送る</>;

  if (import.meta.env.MODE === 'pages') {
    const formUrl = import.meta.env.VITE_CORRECTION_FORM_URL?.trim();
    if (!formUrl || !/^https?:\/\//i.test(formUrl)) return null;
    return <a className={classes} href={formUrl} target="_blank" rel="noopener noreferrer">{label}</a>;
  }

  return <button type="button" className={classes} onClick={onOpen}>{label}</button>;
}

export function CorrectionForm({ person, personId, onClose }: {
  person?: Person;
  personId: string | null;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<'ready' | 'sending' | 'sent' | 'error'>('ready');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setStatus('sending');
    try {
      const response = await fetch('/api/corrections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personId, name: values.get('name'), message: values.get('message') }),
      });
      if (!response.ok) throw new Error('Correction failed');
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  }

  return (
    <div className="correction">
      <h2 id="correction-title">修正を送る</h2>
      {status === 'sent' ? (
        <div className="correction-success" role="status">
          <Check size={25} />
          <p>修正内容を受け付けました。</p>
          <button type="button" className="button button-primary" onClick={onClose}>閉じる</button>
        </div>
      ) : (
        <form onSubmit={submit}>
          {person && <p className="correction-person">{personName(person)}さんの情報</p>}
          <label><span>あなたのお名前 <small>任意</small></span><input name="name" autoComplete="name" maxLength={80} /></label>
          <label>修正内容<textarea name="message" rows={5} maxLength={1000} required
            placeholder={person ? '正しい漢字や誕生日など' : 'どなたの情報かと、修正内容を教えてください'} /></label>
          {status === 'error' && <p className="form-error" role="alert">送信できませんでした。入力内容を確認して、もう一度お試しください。</p>}
          <button className="button button-primary" disabled={status === 'sending'}>
            {status === 'sending' ? '送信中…' : '修正を送信'}
          </button>
        </form>
      )}
    </div>
  );
}
