import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../auth.jsx';
import { TREES } from '../constants.js';
import Avatar from '../components/Avatar.jsx';
import { BOSS_ART, roomBackground, treeArt, treeStageFor } from '../scene/art.js';
import { usePageBackground } from '../scene/pageBackground.js';
import './room.css';

const POLL_MS = 5000;
const CLAIM_WINDOW_MS = 10 * 60_000;
const EARLY_LEAVE_PENALTY = 2; // must match the backend

// "mm:ss" or "h:mm:ss"
function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export default function Room() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, setUser } = useAuth();

  const [room, setRoom] = useState(null);
  const [offset, setOffset] = useState(0); // serverTime - localTime
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { type: 'left' | 'claim', exp, bloomed }
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [boss, setBoss] = useState(null);
  const [frame, setFrame] = useState(0);

  usePageBackground(room?.boss_id ? 'dark' : 'forest');

  const applyRoom = useCallback((r) => {
    setOffset(new Date(r.server_time).getTime() - Date.now());
    setRoom(r);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await api.getRoom(id);
      applyRoom(r);
      // keep the boss HP fresh too (other rooms may be hitting it)
      if (r.boss_id) api.getBoss(r.boss_id).then(setBoss).catch(() => {});
    } catch (err) {
      setError(err.message);
    }
  }, [id, applyRoom]);

  // poll the room so we see people join / start / leave
  useEffect(() => {
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [load]);

  // local clock for the countdown
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      setFrame((f) => 1 - f);
    }, 400);
    return () => clearInterval(t);
  }, []);


  const serverNow = now + offset;
  const endsAt = room?.ends_at ? new Date(room.ends_at).getTime() : null;

  // flip to finished exactly at 00:00 instead of waiting for the next poll
  const status = room && room.status === 'running' && endsAt && serverNow >= endsAt ? 'finished' : room?.status;
  // when the timer hits zero, fetch right away so the tree shows its final state
  useEffect(() => {
    if (status === 'finished') load();
  }, [status, load]);

  const me = room?.members.find((m) => m.user_id === user.id);
  const isHost = room?.host.id === user.id;

  const clock = useMemo(() => {
    if (!room) return '--:--';
    if (status === 'waiting') return formatClock(room.duration_minutes * 60_000);
    if (status === 'running') return formatClock(endsAt - serverNow);
    return '00:00';
  }, [room, status, endsAt, serverNow]);

  // Live boss HP: the server only saves damage when someone leaves or harvests,
  // so we show the damage being dealt right now (1 per focused minute per player).
  const startedMs = room?.started_at ? new Date(room.started_at).getTime() : null;
  const focusingNow = room?.members.filter((m) => m.status === 'joined').length ?? 0;
  const elapsedMin = startedMs ? Math.max(0, Math.floor((Math.min(serverNow, endsAt) - startedMs) / 60_000)) : 0;
  const pendingDamage = status === 'running' || status === 'finished' ? focusingNow * elapsedMin : 0;
  const bossHp = boss ? Math.max(0, boss.current_hp - pendingDamage) : null;
  const bossAlive = bossHp !== null && bossHp > 0;

  // flash the "got hit" frame + floating damage number whenever HP drops
  const prevHp = useRef(null);
  const [hit, setHit] = useState(null); // { amount, key }
  useEffect(() => {
    if (bossHp === null) return;
    if (prevHp.current !== null && bossHp < prevHp.current) {
      const h = { amount: prevHp.current - bossHp, key: Date.now() };
      setHit(h);
      setTimeout(() => setHit((cur) => (cur?.key === h.key ? null : cur)), 900);
    }
    prevHp.current = bossHp;
  }, [bossHp]);

  const bossArt = !boss ? null
    : bossHp === 0 ? BOSS_ART.dead
    : hit ? BOSS_ART.hit
    : bossHp / boss.max_hp < 0.3 ? BOSS_ART.weak
    : BOSS_ART.idle;

  async function act(fn) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message);
      load();
    } finally {
      setBusy(false);
    }
  }

  const join = () => act(async () => applyRoom(await api.joinRoom(id)));
  const start = () => act(async () => applyRoom(await api.startRoom(id)));
  const leave = () =>
    act(async () => {
      const res = await api.leaveRoom(id);
      setUser((prev) => ({ ...prev, ...res.user })); // merge: backend may send a smaller user object
      setConfirmLeave(false);
      if (!res.room) return navigate('/'); // left before it started
      applyRoom(res.room);
      setResult({ type: 'left', exp: res.exp_gained });
    });
  const claim = () =>
    act(async () => {
      const res = await api.claimRoom(id);
      setUser((prev) => ({ ...prev, ...res.user })); // merge: backend may send a smaller user object
      applyRoom(res.room);
      setResult({ type: 'claim', exp: res.exp_gained, bloomed: res.room.bloomed });
    });

  if (!room) {
    return (
      <div className="container">
        {error ? <div className="error-box">{error} <Link to="/">Back to lobby</Link></div> : <p className="pixel loading">LOADING ROOM...</p>}
      </div>
    );
  }

  const tree = TREES[room.tree_type] ?? TREES.cactus;
  const startedAt = room.started_at ? new Date(room.started_at).getTime() : null;
  const minutesSoFar = status === 'running' && me?.status === 'joined'
    ? Math.floor((serverNow - startedAt) / 60_000)
    : 0;
  // leaving before the halfway point costs EXP_PENALTY
  const halfwayAt = startedAt && endsAt ? startedAt + (endsAt - startedAt) / 2 : null;
  const beforeHalfway = status === 'running' && halfwayAt && serverNow < halfwayAt;
  const leaveExp = beforeHalfway ? -EARLY_LEAVE_PENALTY : minutesSoFar;
  const expText = (n) => (n >= 0 ? `+${n}` : `${n}`);

  // ---------- tree + boss ----------
  const won = status === 'finished' && room.bloomed;
  const stage = won ? 3 : treeStageFor(status, room.tree_progress);
  const isBossRoom = Boolean(room.boss_id);
  // the pest only gets a bite in when someone in the room gave up early
  const someoneLeft = room.members.some((m) => m.status === 'left');
  const bitten = isBossRoom && bossAlive && someoneLeft && stage < 3;
  // boss rooms only: the special full-grown "-win" tree appears once the pest is dead
  // or the mission succeeded (session finished and the tree bloomed). Otherwise the normal -3.
  const bossWin = isBossRoom && (bossHp === 0 || won);
  const treeSrc = treeArt(room.tree_type, stage, { bitten, win: bossWin });
  const claimLeft = endsAt ? endsAt + CLAIM_WINDOW_MS - serverNow : 0;

  // members sit on an ellipse around the fire
  // players stand on the lower arc around the tree (left → bottom → right), never behind it
  const seats = room.members.map((m, i) => {
    const n = room.members.length;
    const from = Math.PI - 0.25;
    const to = 0.25;
    const angle = n === 1 ? Math.PI / 2 : from + ((to - from) * i) / (n - 1);
    return { ...m, x: 50 + Math.cos(angle) * 28, y: 55 + Math.sin(angle) * 20 };
  });

  return (
    <div className="container room-page">
      <div className="room-top">
        <Link to="/" className="btn ghost small">◀ LOBBY</Link>
        <div style={{ minWidth: 0 }}>
          <h1 className="room-heading">{room.title}</h1>
          <p className="room-sub">
            {room.topic} · {room.location || 'Online'} · {room.duration_minutes} min · Host {room.host.display_name}
          </p>
        </div>
      </div>

      {/* ---------- the clearing ---------- */}
      <section className={`scene ${status}`} style={roomBackground(room)} aria-label="Focus room scene">

        <div className={`room-tree ${won ? 'won' : ''}`} title={`${tree.name} – ${room.tree_progress}%`}>
          <img src={treeSrc} alt={`${tree.name}, stage ${stage} of 3${bitten ? ', nibbled by the pest' : ''}`} className="pixelated" />
        </div>

        {boss && (
          <div className={`boss-sprite ${hit ? 'hit' : ''} ${bossHp === 0 ? 'dead' : ''}`}>
            <img src={bossArt} alt={`${boss.name}${bossHp === 0 ? ' (defeated)' : ''}`} className="pixelated" />
            {hit && <span key={hit.key} className="dmg pixel">-{hit.amount}</span>}
            <div className="boss-mini-hp" aria-hidden="true">
              <span style={{ width: `${(bossHp / boss.max_hp) * 100}%` }} />
            </div>
          </div>
        )}

        {status === 'running' && <div className="tree-glow" />}

        {seats.map((m) => (
          <div
            key={m.user_id}
            className={`seat-spot ${m.status} ${m.user_id === user.id ? 'me' : ''}`}
            style={{ left: `${m.x}%`, top: `${m.y}%` }}
          >
            {m.status === 'left' && <span className="bubble">👋</span>}
            {m.status === 'completed' && <span className="bubble">🍎</span>}
            <Avatar avatar={m.avatar} size={96} title={m.display_name} framed={false} />
            <span className="nametag">{m.user_id === user.id ? 'YOU' : m.display_name}</span>
          </div>
        ))}

        {/* HUD */}
        <div className="hud hud-clock pixel" aria-live="polite">{clock}</div>
        <div className="hud hud-tree">
          <span>{tree.emoji}</span>
          <div className="bar tree-bar"><span style={{ width: `${room.tree_progress}%` }} /></div>
          <span className="pixel">{room.tree_progress}%</span>
        </div>
      </section>

      {/* ---------- action panel ---------- */}
      <section className="panel room-actions">
        {error && <div className="error-box">{error}</div>}

        {result && (
          <div className="result">
            <h2>{result.type === 'claim' ? '🍎 HARVESTED!' : '👋 SEE YOU NEXT TIME'}</h2>
            <p className={`pixel exp-gain ${result.exp < 0 ? 'negative' : ''}`}>{expText(result.exp)} EXP</p>
            {result.type === 'left' && result.exp < 0 && (
              <p className="muted">You left before halfway this time. Stay past the halfway mark next time to keep your EXP.</p>
            )}
            {result.type === 'claim' && (
              <p className="muted">{result.bloomed ? `Your ${tree.name.toLowerCase()} bloomed! It's now in your garden 🌳` : 'The team tree did not fully bloom this time.'}</p>
            )}
          </div>
        )}

        {status === 'waiting' && (
          <>
            <h2>WAITING FOR PLAYERS</h2>
            <p className="muted">
              {room.member_count}/{room.max_members} joined. {isHost ? 'Start when everyone is here.' : 'The host will start the session.'}
            </p>
            <div className="action-row">
              {!me && <button className="btn" onClick={join} disabled={busy}>▶ JOIN ROOM</button>}
              {isHost && <button className="btn gold" onClick={start} disabled={busy}>▶ START FOCUS</button>}
              {me && <button className="btn ghost" onClick={leave} disabled={busy}>LEAVE ROOM</button>}
            </div>
          </>
        )}

        {status === 'running' && (
          <>
            <h2>{me?.status === 'joined' ? 'FOCUSING...' : 'SESSION IN PROGRESS'}</h2>
            <p className="muted">
              {me?.status === 'joined'
                ? 'Put your phone down or lock the screen — your time keeps counting.'
                : 'You can watch the team grow their tree.'}
            </p>
            {me?.status === 'joined' && !confirmLeave && (
              <div className="action-row">
                <button className="btn ghost" onClick={() => setConfirmLeave(true)}>👋 I NEED TO GO</button>
              </div>
            )}
            {confirmLeave && (
              <div className="confirm">
                {beforeHalfway ? (
                  <p>
                    It's not halfway yet — leaving now costs <b>{EARLY_LEAVE_PENALTY} EXP</b>.
                    Stay <b>{formatClock(halfwayAt - serverNow)}</b> more and you keep EXP for the time you stayed instead.
                  </p>
                ) : (
                  <p>Leave now? You keep <b>+{minutesSoFar} EXP</b> for the time you stayed, and the team tree keeps growing.</p>
                )}
                <div className="action-row">
                  <button className="btn red" onClick={leave} disabled={busy}>LEAVE ({expText(leaveExp)} EXP)</button>
                  <button className="btn" onClick={() => setConfirmLeave(false)}>KEEP FOCUSING</button>
                </div>
              </div>
            )}
          </>
        )}

        {status === 'finished' && !result && (
          <>
            <h2>{room.bloomed ? 'THE TREE BLOOMED! 🌸' : "TIME'S UP!"}</h2>
            {me?.status === 'joined' && claimLeft > 0 && (
              <>
                <p className="muted">Harvest within {formatClock(claimLeft)} to collect your EXP.</p>
                <div className="action-row">
                  <button className="btn gold harvest" onClick={claim} disabled={busy}>🍎 HARVEST (+{room.duration_minutes + 10} EXP)</button>
                </div>
              </>
            )}
            {me?.status === 'joined' && claimLeft <= 0 && <p className="muted">The harvest window has closed.</p>}
            {me?.status === 'completed' && <p className="muted">Already harvested — nice work!</p>}
            {me?.status === 'left' && <p className="muted">You left early this time. Your EXP for the time you stayed is saved.</p>}
            {!me && <p className="muted">This session is over.</p>}
          </>
        )}

        {status !== 'waiting' && (status === 'finished' || result) && (
          <div className="action-row">
            <Link to="/" className="btn ghost small">◀ BACK TO LOBBY</Link>
          </div>
        )}

        {boss && (
          <div className="boss">
            <div className="row">
              <span className="pixel boss-name">⚔ {boss.name}</span>
              <span className="spacer" />
              <span className="pixel boss-hp">{bossHp === 0 ? 'DEFEATED!' : `${bossHp}/${boss.max_hp} HP`}</span>
            </div>
            <div className="bar boss-bar"><span style={{ width: `${(bossHp / boss.max_hp) * 100}%` }} /></div>
            <small className="muted">
              {bossHp === 0
                ? 'The pest ran away — your trees are safe! 🎉'
                : `Every focused minute deals 1 damage per player.${status === 'running' ? ` ${focusingNow} focusing now.` : ''}`}
            </small>
          </div>
        )}
      </section>
    </div>
  );
}
