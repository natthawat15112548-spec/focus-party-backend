import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePageBackground } from '../scene/pageBackground.js';
import { api, ApiError } from '../api/client';
import PlayerBar from '../components/PlayerBar.jsx';
import RoomCard from '../components/RoomCard.jsx';
import CreateRoomModal from '../components/CreateRoomModal.jsx';
import './lobby.css';

const TABS = [
  { key: 'waiting', label: 'OPEN' },
  { key: 'running', label: 'FOCUSING NOW' },
];

export default function Lobby() {
  const navigate = useNavigate();
  usePageBackground('forest');
  const [tab, setTab] = useState('waiting');
  const [topic, setTopic] = useState('');
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joiningId, setJoiningId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    try {
      setError('');
      setRooms(await api.listRooms({ status: tab, topic: topic.trim() || undefined }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [tab, topic]);

  // reload when filters change (debounced for typing), and refresh every 10s
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(load, 300);
    const interval = setInterval(load, 10_000);
    return () => {
      clearTimeout(t);
      clearInterval(interval);
    };
  }, [load]);

  async function join(room) {
    setJoiningId(room.id);
    try {
      await api.joinRoom(room.id);
      navigate(`/room/${room.id}`);
    } catch (err) {
      // already a member → just go in
      if (err instanceof ApiError && err.message.toLowerCase().includes('already in')) {
        navigate(`/room/${room.id}`);
      } else {
        setError(err.message);
        load();
      }
    } finally {
      setJoiningId(null);
    }
  }

  return (
    <div className="container">
      <PlayerBar />

      <section className="lobby-head">
        <div>
          <h1>LOBBY</h1>
          <p className="lobby-sub">Pick a room, join the party, focus together.</p>
        </div>
        <button className="btn gold" onClick={() => setShowCreate(true)}>+ CREATE ROOM</button>
      </section>

      <div className="lobby-controls">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              className={`btn small ${tab === t.key ? '' : 'ghost'}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          className="input search"
          placeholder="🔍 Search topic (Calculus, TOEIC...)"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          aria-label="Search by topic"
        />
      </div>

      {error && <div className="error-box">{error}</div>}

      {loading && rooms.length === 0 ? (
        <p className="pixel empty">LOADING ROOMS...</p>
      ) : rooms.length === 0 ? (
        <div className="panel empty-panel">
          <p style={{ fontSize: 40, margin: 0 }}>🌱</p>
          <h3>NO ROOMS HERE YET</h3>
          <p className="muted">Be the first — create a room and others can join you.</p>
          <button className="btn" onClick={() => setShowCreate(true)}>+ CREATE ROOM</button>
        </div>
      ) : (
        <div className="room-grid">
          {rooms.map((room) => (
            <RoomCard key={room.id} room={room} onJoin={join} joining={joiningId === room.id} />
          ))}
        </div>
      )}

      {showCreate && (
        <CreateRoomModal
          onClose={() => setShowCreate(false)}
          onCreated={(room) => navigate(`/room/${room.id}`)}
        />
      )}
    </div>
  );
}
