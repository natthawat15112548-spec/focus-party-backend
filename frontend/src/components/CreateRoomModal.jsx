import { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import { DURATION_PRESETS, TREES } from '../constants.js';
import { useAuth } from '../auth.jsx';
import { treeArt } from '../scene/art.js';

export default function CreateRoomModal({ onClose, onCreated }) {
  const { user } = useAuth();
  const [form, setForm] = useState({
    title: '',
    topic: '',
    location: '',
    tree_type: 'cactus',
    duration_minutes: 25,
    max_members: 4,
    boss_id: '',
  });
  const [bosses, setBosses] = useState([]);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.listBosses().then((list) => setBosses(list.filter((b) => !b.defeated_at))).catch(() => {});
  }, []);

  // close with Esc
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage('');
    try {
      const room = await api.createRoom({
        ...form,
        duration_minutes: Number(form.duration_minutes),
        max_members: Number(form.max_members),
        boss_id: form.boss_id ? Number(form.boss_id) : null,
      });
      onCreated(room);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.errors);
        setMessage(err.message);
      } else setMessage('Something went wrong');
    } finally {
      setSaving(false);
    }
  }

  const err = (key) => errors[key] && <span className="field-error">{errors[key][0]}</span>;

  return (
    <div className="overlay" onClick={onClose}>
      <form className="panel modal" onClick={(e) => e.stopPropagation()} onSubmit={submit} role="dialog" aria-labelledby="create-title">
        <div className="row" style={{ marginBottom: 16 }}>
          <h2 id="create-title">NEW ROOM</h2>
          <span className="spacer" />
          <button type="button" className="btn ghost small" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {message && <div className="error-box">{message}</div>}

        <div className="field">
          <label htmlFor="title">ROOM NAME</label>
          <input id="title" className="input" value={form.title} onChange={set('title')} placeholder="e.g. Midterm grind" maxLength={60} autoFocus />
          {err('title')}
        </div>

        <div className="field">
          <label htmlFor="topic">TOPIC</label>
          <input id="topic" className="input" value={form.topic} onChange={set('topic')} placeholder="e.g. Calculus, TOEIC, Coding" maxLength={40} />
          {err('topic')}
        </div>

        <div className="field">
          <label htmlFor="location">LOCATION (OPTIONAL)</label>
          <input id="location" className="input" value={form.location} onChange={set('location')} placeholder="Leave empty for online" maxLength={60} />
        </div>

        <div className="field">
          <label>TREE</label>
          <div className="tree-picker">
            {Object.entries(TREES).map(([key, tree]) => {
              const locked = user.level < tree.unlockLevel;
              return (
                <button
                  type="button"
                  key={key}
                  className={`tree-option ${form.tree_type === key ? 'selected' : ''}`}
                  onClick={() => setForm({ ...form, tree_type: key })}
                  disabled={locked}
                  aria-pressed={form.tree_type === key}
                >
                  <span className="tree-thumb">
                    <img src={treeArt(key, 3)} alt="" className="pixelated" />
                    {locked && <span className="lock">🔒</span>}
                  </span>
                  <span className="pixel" style={{ fontSize: 8 }}>{locked ? `LV.${tree.unlockLevel}` : tree.name}</span>
                </button>
              );
            })}
          </div>
          {err('tree_type')}
        </div>

        <div className="field">
          <label>DURATION</label>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {DURATION_PRESETS.map((m) => (
              <button
                type="button"
                key={m}
                className={`btn small ${Number(form.duration_minutes) === m ? 'gold' : 'ghost'}`}
                onClick={() => setForm({ ...form, duration_minutes: m })}
              >
                {m} MIN
              </button>
            ))}
            <input
              type="number"
              className="input"
              style={{ width: 90 }}
              min={1}
              max={180}
              value={form.duration_minutes}
              onChange={set('duration_minutes')}
              aria-label="Custom minutes"
            />
          </div>
          {err('duration_minutes')}
        </div>

        <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="max">MAX PLAYERS</label>
            <select id="max" className="input" value={form.max_members} onChange={set('max_members')}>
              {[2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            {err('max_members')}
          </div>
          <div className="field" style={{ flex: 1 }}>
            <label htmlFor="boss">FIGHT A BOSS?</label>
            <select id="boss" className="input" value={form.boss_id} onChange={set('boss_id')}>
              <option value="">No boss</option>
              {bosses.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.current_hp} HP)</option>
              ))}
            </select>
          </div>
        </div>

        <button className="btn block" type="submit" disabled={saving}>
          {saving ? 'CREATING...' : 'CREATE ROOM'}
        </button>
      </form>
    </div>
  );
}
