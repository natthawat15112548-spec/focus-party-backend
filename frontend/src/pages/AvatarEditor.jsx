import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { usePageBackground } from '../scene/pageBackground.js';
import { useAuth } from '../auth.jsx';
import Avatar from '../components/Avatar.jsx';
import {
  HAIR_COLORS, HAIR_STYLES, OUTFIT_COLORS, OUTFIT_NAMES, OUTFITS, SKIN_TONES, normalizeAvatar, randomAvatar,
} from '../avatar/parts.js';
import './avatar.css';

function Swatches({ label, palettes, value, onChange }) {
  return (
    <fieldset className="option-group">
      <legend>{label}</legend>
      <div className="swatches">
        {Object.entries(palettes).map(([name, [light, base, shadow]]) => (
          <button
            key={name}
            type="button"
            className={`swatch ${value === name ? 'selected' : ''}`}
            style={{ background: `linear-gradient(135deg, ${light} 0 30%, ${base} 30% 70%, ${shadow} 70%)` }}
            onClick={() => onChange(name)}
            aria-pressed={value === name}
            aria-label={name}
            title={name}
          />
        ))}
      </div>
    </fieldset>
  );
}

function Styles({ label, options, value, onChange, preview, names }) {
  return (
    <fieldset className="option-group">
      <legend>{label}</legend>
      <div className="style-grid">
        {options.map((n) => (
          <button
            key={n}
            type="button"
            className={`style-option ${value === n ? 'selected' : ''}`}
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            aria-label={names?.[n] ?? `${label} ${n}`}
            title={names?.[n]}
          >
            <Avatar avatar={preview(n)} size={64} framed={false} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function AvatarEditor() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  usePageBackground('forest');
  const [avatar, setAvatar] = useState(() => normalizeAvatar(user.avatar));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (value) => setAvatar((a) => ({ ...a, [key]: value }));

  async function save() {
    setSaving(true);
    setError('');
    try {
      const updated = await api.updateAvatar(avatar);
      setUser((prev) => ({ ...prev, ...updated }));
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="container avatar-page">
      <div className="row" style={{ marginBottom: 16 }}>
        <Link to="/" className="btn ghost small">◀ LOBBY</Link>
        <h1 className="avatar-heading">CHARACTER</h1>
      </div>

      <div className="avatar-layout">
        <section className="panel preview-panel">
          <div className="preview-stage">
            <Avatar avatar={avatar} size={192} framed={false} title="Your character" />
          </div>
          <h2 style={{ textAlign: 'center' }}>{user.display_name}</h2>
          <p className="muted" style={{ textAlign: 'center', margin: '6px 0 14px' }}>Lv.{user.level}</p>
          {error && <div className="error-box">{error}</div>}
          <div className="preview-actions">
            <button type="button" className="btn ghost" onClick={() => setAvatar(randomAvatar())}>🎲 RANDOM</button>
            <button type="button" className="btn gold" onClick={save} disabled={saving}>{saving ? 'SAVING...' : '✔ SAVE'}</button>
          </div>
        </section>

        <section className="panel options-panel">
          <Styles label="HAIR" options={HAIR_STYLES} value={avatar.hair} onChange={set('hair')} preview={(n) => ({ ...avatar, hair: n })} />
          <Swatches label="HAIR COLOR" palettes={HAIR_COLORS} value={avatar.hairColor} onChange={set('hairColor')} />
          <Styles label="OUTFIT" options={OUTFITS} value={avatar.outfit} onChange={set('outfit')} preview={(n) => ({ ...avatar, outfit: n })} names={OUTFIT_NAMES} />
          <Swatches label="OUTFIT COLOR" palettes={OUTFIT_COLORS} value={avatar.outfitColor} onChange={set('outfitColor')} />
          <Swatches label="SKIN" palettes={SKIN_TONES} value={avatar.skin} onChange={set('skin')} />
        </section>
      </div>
    </div>
  );
}
