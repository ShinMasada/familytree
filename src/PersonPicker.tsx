import { useId, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { personName, personReading, searchPeople, type Family } from './family';

export function PersonPicker({ people, label, selected, omit, onSelect }: {
  people: Family['people'];
  label: string;
  selected: string | null;
  omit?: string | null;
  onSelect: (id: string | null) => void;
}) {
  const inputId = useId();
  const resultsId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const matches = (query.trim() ? searchPeople(people, query, { romaji: true }) : Object.entries(people))
    .filter(([id]) => id !== omit);

  function choose(id: string) {
    onSelect(id);
    setQuery('');
    setOpen(false);
    document.getElementById(inputId)?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && open && matches.length && !event.nativeEvent.isComposing) {
      event.preventDefault();
      choose(matches[0][0]);
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div className="person-picker" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <label htmlFor={inputId}>{label}</label>
      <div className="picker-input">
        <input id={inputId} type="search" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="名前・かな・ローマ字で検索"
          value={selected ? personName(people[selected]) : query}
          aria-controls={open ? resultsId : undefined}
          onFocus={() => { if (!selected) setOpen(true); }}
          onKeyDown={handleKeyDown}
          onChange={(event) => {
            onSelect(null);
            setQuery(event.target.value);
            setOpen(true);
          }} />
        {selected && (
          <button type="button" className="icon-button" aria-label={`${label}の選択を解除`} onClick={() => {
            onSelect(null);
            setOpen(true);
            document.getElementById(inputId)?.focus();
          }}><X size={17} /></button>
        )}
      </div>
      {open && !selected && (
        <div className="picker-results" id={resultsId}>
          {matches.length ? (
            <ul aria-label={`${label}の候補`}>
              {matches.map(([id, person]) => (
                <li key={id}><button type="button" onClick={() => choose(id)}>
                  <strong>{personName(person)}</strong>
                  <small>{personReading(person)}{person.uncertainReading ? '？' : ''}</small>
                </button></li>
              ))}
            </ul>
          ) : <p role="status">見つかりませんでした。</p>}
        </div>
      )}
    </div>
  );
}
