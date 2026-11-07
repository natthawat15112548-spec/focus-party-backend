import { TREES } from '../constants.js';
import Avatar from './Avatar.jsx';
import { treeArt } from '../scene/art.js';

export default function RoomCard({ room, onJoin, joining }) {
  const tree = TREES[room.tree_type] ?? TREES.cactus;
  const full = room.member_count >= room.max_members;
  const running = room.status === 'running';

  let button;
  if (running) button = <button className="btn ghost small" disabled>IN PROGRESS</button>;
  else if (full) button = <button className="btn red small" disabled>FULL</button>;
  else button = (
    <button className="btn small" onClick={() => onJoin(room)} disabled={joining}>
      {joining ? '...' : '▶ JOIN'}
    </button>
  );

  return (
    <article className="panel room-card">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="tree-badge" title={tree.name}>
          <img src={treeArt(room.tree_type, 3)} alt={tree.name} className="pixelated" />
        </div>
        <div style={{ minWidth: 0 }}>
          <h3 className="room-title">{room.title}</h3>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            <span className="chip blue">{room.topic}</span>
            {room.boss_id && <span className="chip red">⚔ BOSS</span>}
          </div>
        </div>
      </div>

      <ul className="room-meta">
        <li>⏱ {room.duration_minutes} min</li>
        <li>📍 {room.location || 'Online'}</li>
      </ul>

      {/* seats as pixel dots */}
      <div className="row" style={{ gap: 4 }} aria-label={`${room.member_count} of ${room.max_members} seats taken`}>
        {Array.from({ length: room.max_members }, (_, i) => (
          <span key={i} className={`seat ${i < room.member_count ? 'taken' : ''}`} />
        ))}
        <span className="pixel" style={{ fontSize: 9, marginLeft: 6 }}>
          {room.member_count}/{room.max_members}
        </span>
      </div>

      <footer className="row room-footer">
        <Avatar avatar={room.host.avatar} size={28} />
        <small className="muted" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Host: {room.host.display_name} · Lv.{room.host.level}
        </small>
        <span className="spacer" />
        {button}
      </footer>
    </article>
  );
}
