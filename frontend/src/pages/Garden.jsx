import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth.jsx';
import { TREES } from '../constants.js';
import { GARDEN_BACKGROUND, GARDEN_PLOTS, treeArt } from '../scene/art.js';
import { PAGE_BACKGROUNDS, loadGardenBackground, saveGardenBackground, usePageBackground } from '../scene/pageBackground.js';
import './garden.css';

const PER_PAGE = GARDEN_PLOTS.length; // 12

function formatDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** what a finished session leaves behind in the garden */
function plantFor(entry) {
  if (entry.bloomed) {
    // boss rooms that succeeded grow their special tree
    return { src: treeArt(entry.tree_type, 3, { win: Boolean(entry.boss_id) }), label: entry.boss_id ? 'Boss victory' : 'Bloomed' };
  }
  const stage = (entry.tree_progress ?? 0) >= 35 ? 2 : 1;
  return { src: treeArt(entry.tree_type, stage), label: 'Did not fully bloom' };
}

export default function Garden() {
  const { user } = useAuth();
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [pageBg, setPageBg] = useState(loadGardenBackground);
  usePageBackground(pageBg);
  const pickBg = (key) => { setPageBg(key); saveGardenBackground(key); };

  useEffect(() => {
    api
      .garden()
      // oldest first, so new trees fill the next empty plot
      .then((list) => setEntries([...list].sort((a, b) => a.finished_at.localeCompare(b.finished_at))))
      .catch((err) => setError(err.message));
  }, []);

  const pages = Math.max(1, Math.ceil((entries?.length ?? 0) / PER_PAGE));
  const onPage = useMemo(() => (entries ?? []).slice(page * PER_PAGE, (page + 1) * PER_PAGE), [entries, page]);
  const bloomedCount = entries?.filter((e) => e.bloomed).length ?? 0;

  // open on the newest page
  useEffect(() => {
    if (entries) setPage(Math.max(0, Math.ceil(entries.length / PER_PAGE) - 1));
  }, [entries]);

  return (
    <div className="container garden-page">
      <div className="row garden-top">
        <Link to="/" className="btn ghost small">◀ LOBBY</Link>
        <div>
          <h1 className="garden-heading">{user.display_name}&apos;s GARDEN</h1>
          {entries && (
            <p className="garden-sub">
              {entries.length} planted · {bloomedCount} bloomed
            </p>
          )}
        </div>
        <span className="spacer" />
        <div className="bg-picker" role="radiogroup" aria-label="Page background">
          {Object.entries(PAGE_BACKGROUNDS).map(([key, bg]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={pageBg === key}
              className={`bg-option ${pageBg === key ? 'selected' : ''}`}
              style={{ backgroundImage: `url(${import.meta.env.BASE_URL}bg/${bg.file}-sm.webp)` }}
              onClick={() => pickBg(key)}
              title={bg.name}
            >
              <span className="pixel">{bg.name}</span>
            </button>
          ))}
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      <section className="garden-scene" style={GARDEN_BACKGROUND} aria-label="Your garden">
        {onPage.map((entry, i) => {
          const plot = GARDEN_PLOTS[i];
          const plant = plantFor(entry);
          const isSelected = selected?.room_id === entry.room_id;
          return (
            <button
              key={entry.room_id}
              type="button"
              className={`plant ${isSelected ? 'selected' : ''} ${entry.bloomed ? '' : 'small'}`}
              // tree art touches the ground at 87.5% of its height
              style={{ left: `${plot.x}%`, top: `${plot.y}%`, zIndex: 10 + Math.floor(i / 4) }}
              onClick={() => setSelected(isSelected ? null : entry)}
              aria-label={`${entry.title}, ${plant.label}`}
              title={entry.title}
            >
              <img src={plant.src} alt="" className="pixelated" />
            </button>
          );
        })}

        {entries && entries.length === 0 && (
          <div className="garden-empty panel">
            <h3>NOTHING PLANTED YET</h3>
            <p className="muted">Finish a focus session to plant your first tree here.</p>
            <Link to="/" className="btn small">FIND A ROOM</Link>
          </div>
        )}

        {pages > 1 && (
          <div className="garden-pager">
            <button className="btn ghost small" onClick={() => { setPage((p) => p - 1); setSelected(null); }} disabled={page === 0} aria-label="Previous field">◀</button>
            <span className="pixel">FIELD {page + 1}/{pages}</span>
            <button className="btn ghost small" onClick={() => { setPage((p) => p + 1); setSelected(null); }} disabled={page === pages - 1} aria-label="Next field">▶</button>
          </div>
        )}
      </section>

      <section className="panel garden-info" aria-live="polite">
        {selected ? (
          <div className="row" style={{ alignItems: 'center', gap: 14 }}>
            <img src={plantFor(selected).src} alt="" className="pixelated info-tree" />
            <div style={{ minWidth: 0 }}>
              <h3 style={{ overflowWrap: 'anywhere' }}>{selected.title}</h3>
              <p className="muted" style={{ margin: '6px 0 0' }}>
                {(TREES[selected.tree_type] ?? TREES.cactus).name} · {plantFor(selected).label} · {formatDate(selected.finished_at)}
              </p>
            </div>
          </div>
        ) : (
          <p className="muted" style={{ margin: 0 }}>
            {entries === null ? 'Loading your garden…' : 'Tap a tree to see which session grew it.'}
          </p>
        )}
      </section>
    </div>
  );
}
