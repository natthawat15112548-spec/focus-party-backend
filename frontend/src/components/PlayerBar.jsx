import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { EXP_PER_LEVEL } from '../constants.js';
import Avatar from './Avatar.jsx';

// Top bar: avatar + name + level + EXP bar
export default function PlayerBar() {
  const { user, logout } = useAuth();
  const expInLevel = user.exp % EXP_PER_LEVEL;

  return (
    <header className="panel player-bar">
      <Link to="/avatar" title="Edit avatar">
        <Avatar avatar={user.avatar} size={56} />
      </Link>
      <div className="player-info">
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <h2>{user.display_name}</h2>
          <span className="chip gold-chip">LV.{user.level}</span>
        </div>
        <div className="bar" aria-label={`${expInLevel} of ${EXP_PER_LEVEL} EXP`}>
          <span style={{ width: `${expInLevel}%` }} />
        </div>
        <small className="muted">{expInLevel} / {EXP_PER_LEVEL} EXP</small>
      </div>
      <nav className="player-nav">
        <Link to="/garden" className="btn ghost small">🌳 GARDEN</Link>
        <button className="btn ghost small" onClick={logout}>EXIT</button>
      </nav>
    </header>
  );
}
