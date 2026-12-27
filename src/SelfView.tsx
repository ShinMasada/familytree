import { useState } from 'react';
import { PersonPicker } from './PersonPicker';
import type { Family } from './family';

export function SelfView({ people, current, onSave }: {
  people: Family['people'];
  current: string | null;
  onSave: (id: string | null) => void;
}) {
  const [selected, setSelected] = useState(current);

  return (
    <section className="family-feature">
      <h2 id="self-view-title">自分から見る</h2>
      <p className="self-note">このブラウザーで最初に開く枝を選びます。</p>
      <PersonPicker people={people} label="自分の名前" selected={selected} onSelect={setSelected} />
      <div className="self-actions">
        <button type="button" className="button button-primary" disabled={!selected}
          onClick={() => { if (selected) onSave(selected); }}>
          {selected && selected === current ? '自分の枝を表示' : '保存して表示'}
        </button>
        {current && (
          <button type="button" className="button button-outline" onClick={() => onSave(null)}>登録を解除</button>
        )}
      </div>
    </section>
  );
}
