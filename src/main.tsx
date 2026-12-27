import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { Family } from './family';
import './styles.css';

const rosterUrl = import.meta.env.MODE === 'pages' ? `${import.meta.env.BASE_URL}family.json` : '/api/family';

function FamilyTree() {
  const [family, setFamily] = useState<Family>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(rosterUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Family data unavailable');
        return response.json() as Promise<Family>;
      })
      .then(setFamily)
      .catch((error: Error) => {
        if (error.name !== 'AbortError') setFailed(true);
      });
    return () => controller.abort();
  }, []);

  if (family) return <App family={family} />;
  return (
    <main className="page-status">
      <h1>中山家の家系図</h1>
      <p role="status">{failed ? '家系図を読み込めませんでした。' : '家系図を読み込んでいます…'}</p>
      {failed && <button className="button button-primary" onClick={() => window.location.reload()}>再読み込み</button>}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><FamilyTree /></StrictMode>);
