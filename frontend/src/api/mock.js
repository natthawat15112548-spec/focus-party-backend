// In-browser fake backend that follows the same API contract and game rules as the Yii2 API.
// Data is kept in localStorage so it survives page refresh. Use mockDebug.reset() to start over.
//
// Test accounts (all use password "password123"):
//   august (Lv.3), mint (Lv.1), ploy (Lv.6), ken (Lv.2)
//
// Tip: set VITE_MOCK_MINUTE_MS=1000 in .env so "1 minute" in the game = 1 real second.

import { ApiError, getToken } from './shared.js';

const env = import.meta.env ?? {};
const MINUTE_MS = Number(env.VITE_MOCK_MINUTE_MS) || 60_000;
const CLAIM_WINDOW_MS = 10 * 60_000; // always 10 real minutes, like the real API
const CLAIM_BONUS_EXP = 10;
const EARLY_LEAVE_PENALTY = 2;
const BLOOM_RATIO = 0.8;
const STORAGE_KEY = 'focusparty_mock_db_v3'; // bump to reset old saved mock data
export const MOCK_PASSWORD = 'password123';

export const TREE_UNLOCKS = { cactus: 1, sakura: 3, mushroom: 5 };

// ---------- helpers ----------
const levelOf = (exp) => Math.floor(exp / 100) + 1;
const unlockedTrees = (level) =>
  Object.entries(TREE_UNLOCKS)
    .filter(([, lv]) => level >= lv)
    .map(([tree]) => tree);
const iso = (ms) => (ms == null ? null : new Date(ms).toISOString());
const delay = () => new Promise((r) => setTimeout(r, 150 + Math.random() * 200));
const clone = (x) => JSON.parse(JSON.stringify(x));
const fail = (status, message, errors = {}) => {
  throw new ApiError(status, message, errors);
};

// ---------- database ----------
function seed() {
  const now = Date.now();
  const m = MINUTE_MS;
  const day = 86_400_000;

  const users = [
    { id: 1, username: 'august', password: MOCK_PASSWORD, display_name: 'August', avatar: { hair: 3, hairColor: 'brown', outfit: 3, outfitColor: 'green', skin: 'peach' }, exp: 250 },
    { id: 2, username: 'mint', password: MOCK_PASSWORD, display_name: 'Mint', avatar: { hair: 2, hairColor: 'mint', outfit: 1, outfitColor: 'white', skin: 'light' }, exp: 40 },
    { id: 3, username: 'ploy', password: MOCK_PASSWORD, display_name: 'Ploy', avatar: { hair: 4, hairColor: 'pink', outfit: 5, outfitColor: 'navy', skin: 'tan' }, exp: 520 },
    { id: 4, username: 'ken', password: MOCK_PASSWORD, display_name: 'Ken', avatar: { hair: 1, hairColor: 'black', outfit: 2, outfitColor: 'red', skin: 'brown' }, exp: 120 },
  ];

  const bosses = [
    { id: 1, name: 'Calculus Dragon', topic: 'Calculus', max_hp: 500, current_hp: 320, created_by: 3, defeated_at: null },
    { id: 2, name: 'TOEIC Golem', topic: 'TOEIC', max_hp: 300, current_hp: 0, created_by: 1, defeated_at: now - 2 * day },
  ];

  const room = (o) => ({
    location: null, boss_id: null, started_at: null, ends_at: null, members_at_start: 0, created_at: now - day, ...o,
  });
  const rooms = [
    room({ id: 1, host_id: 3, title: 'Calculus grind', topic: 'Calculus', tree_type: 'mushroom', duration_minutes: 50, max_members: 5, status: 'waiting', boss_id: 1 }),
    room({ id: 2, host_id: 4, title: 'TOEIC reading sprint', topic: 'TOEIC', tree_type: 'cactus', duration_minutes: 25, max_members: 4, status: 'waiting' }),
    room({ id: 3, host_id: 3, title: 'Late night coding', topic: 'Coding', tree_type: 'sakura', duration_minutes: 50, max_members: 5, status: 'running', started_at: now - 15 * m, ends_at: now + 35 * m, members_at_start: 3 }),
    room({ id: 4, host_id: 2, title: 'Chill reading', topic: 'Reading', tree_type: 'cactus', duration_minutes: 30, max_members: 3, status: 'waiting', location: 'Library 3F' }),
    room({ id: 5, host_id: 1, title: 'Physics review', topic: 'Physics', tree_type: 'sakura', duration_minutes: 25, max_members: 4, status: 'running', started_at: now - 3 * 60 * m, ends_at: now - 3 * 60 * m + 25 * m, members_at_start: 2 }),
    room({ id: 6, host_id: 1, title: 'Morning focus', topic: 'Reading', tree_type: 'cactus', duration_minutes: 25, max_members: 4, status: 'running', started_at: now - day, ends_at: now - day + 25 * m, members_at_start: 2 }),
  ];

  const member = (o) => ({ status: 'joined', focused_seconds: 0, joined_at: now - day, left_at: null, claimed_at: null, ...o });
  const room_members = [
    member({ id: 1, room_id: 1, user_id: 3 }),
    member({ id: 2, room_id: 1, user_id: 4 }),
    member({ id: 3, room_id: 2, user_id: 4 }),
    member({ id: 4, room_id: 2, user_id: 2 }),
    member({ id: 5, room_id: 3, user_id: 3 }),
    member({ id: 6, room_id: 3, user_id: 4 }),
    member({ id: 7, room_id: 3, user_id: 2, status: 'left', focused_seconds: 5 * 60, left_at: now - 10 * m }),
    member({ id: 8, room_id: 4, user_id: 2 }),
    member({ id: 9, room_id: 5, user_id: 1, status: 'completed', focused_seconds: 25 * 60, claimed_at: now - 3 * 60 * m + 26 * m }),
    member({ id: 10, room_id: 5, user_id: 3, status: 'completed', focused_seconds: 25 * 60, claimed_at: now - 3 * 60 * m + 27 * m }),
    member({ id: 11, room_id: 6, user_id: 1, status: 'completed', focused_seconds: 25 * 60, claimed_at: now - day + 26 * m }),
    member({ id: 12, room_id: 6, user_id: 2, status: 'left', focused_seconds: 10 * 60, left_at: now - day + 10 * m }),
  ];

  // past sessions for august so the garden isn't empty in the demo
  const past = [
    ['Grammar drills', 'TOEIC', 'cactus', true, null], ['Essay outline', 'Writing', 'sakura', true, null],
    ['Midterm review', 'Calculus', 'sakura', true, 1], ['Flashcards', 'Japanese', 'cactus', false, null],
    ['Portfolio night', 'Design', 'mushroom', true, null], ['Lab report', 'Physics', 'cactus', true, null],
    ['Listening part 3', 'TOEIC', 'mushroom', true, 2],
  ];
  past.forEach(([title, topic, tree_type, bloomed, boss_id], i) => {
    const id = 100 + i;
    const start = now - (past.length - i + 1) * day;
    rooms.push(room({ id, host_id: 1, title, topic, tree_type, duration_minutes: 25, max_members: 4, status: 'running', boss_id, started_at: start, ends_at: start + 25 * m, members_at_start: 1 }));
    room_members.push(member({ id: 200 + i, room_id: id, user_id: 1, status: bloomed ? 'completed' : 'left', focused_seconds: bloomed ? 25 * 60 : 12 * 60 }));
  });

  return { users, bosses, rooms, room_members, tokens: {} };
}

let db = load();

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return seed();
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* ignore */
  }
}

const nextId = (rows) => rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;

// ---------- game rules ----------
const statusOf = (room, now) => (room.status === 'running' && now >= room.ends_at ? 'finished' : room.status);
const membersOf = (roomId) => db.room_members.filter((m) => m.room_id === roomId);
const activeMembers = (roomId) => membersOf(roomId).filter((m) => m.status !== 'left');

// seconds focused so far (in game time)
function focusSecondsOf(room, member, now) {
  if (member.status !== 'joined') return member.focused_seconds;
  if (!room.started_at) return 0;
  const end = Math.min(now, room.ends_at);
  return Math.max(0, Math.floor(((end - room.started_at) / MINUTE_MS) * 60));
}

function treeStats(room, now) {
  if (!room.started_at || room.members_at_start === 0) return { tree_progress: 0, bloomed: false };
  const target = BLOOM_RATIO * room.duration_minutes * 60 * room.members_at_start;
  const total = membersOf(room.id).reduce((sum, m) => sum + focusSecondsOf(room, m, now), 0);
  const tree_progress = Math.min(100, Math.round((total / target) * 100));
  return { tree_progress, bloomed: statusOf(room, now) === 'finished' && tree_progress >= 100 };
}

function damageBoss(room, minutes, now) {
  if (!room.boss_id || minutes <= 0) return;
  const boss = db.bosses.find((b) => b.id === room.boss_id);
  if (!boss || boss.defeated_at) return;
  boss.current_hp = Math.max(0, boss.current_hp - minutes);
  if (boss.current_hp === 0) boss.defeated_at = now;
}

// ---------- serializers (shape of API responses) ----------
const findUser = (id) => db.users.find((u) => u.id === id);

const publicUser = (u) => ({ id: u.id, display_name: u.display_name, avatar: u.avatar, level: levelOf(u.exp) });

const fullUser = (u) => {
  const level = levelOf(u.exp);
  return { id: u.id, username: u.username, display_name: u.display_name, avatar: u.avatar, exp: u.exp, level, unlocked_trees: unlockedTrees(level) };
};

function roomSummary(room, now) {
  return {
    id: room.id,
    title: room.title,
    topic: room.topic,
    location: room.location,
    tree_type: room.tree_type,
    duration_minutes: room.duration_minutes,
    max_members: room.max_members,
    status: statusOf(room, now),
    started_at: iso(room.started_at),
    ends_at: iso(room.ends_at),
    boss_id: room.boss_id,
    host: publicUser(findUser(room.host_id)),
    member_count: activeMembers(room.id).length,
  };
}

function roomDetail(room, now) {
  return {
    ...roomSummary(room, now),
    members: membersOf(room.id).map((m) => ({ user_id: m.user_id, ...publicUser(findUser(m.user_id)), status: m.status })),
    server_time: iso(now),
    ...treeStats(room, now),
  };
}

const bossOut = (b) => ({ ...b, defeated_at: iso(b.defeated_at) });

// ---------- guards ----------
function currentUser() {
  const userId = db.tokens[getToken()];
  const user = userId && findUser(userId);
  if (!user) fail(401, 'Please log in');
  return user;
}

function getRoomOr404(id) {
  const room = db.rooms.find((r) => r.id === Number(id));
  if (!room) fail(404, 'Room not found');
  return room;
}

function issueToken(user) {
  const token = `mock-${user.id}-${Math.random().toString(36).slice(2)}`;
  db.tokens[token] = user.id;
  return token;
}

// wraps each handler: fake latency, save after success, return a copy
const handler = (fn) => async (...args) => {
  await delay();
  const result = fn(...args);
  save();
  return clone(result);
};

// ---------- API (same names as realApi in client.js) ----------
export const mockApi = {
  register: handler(({ username = '', password = '', display_name = '' } = {}) => {
    const errors = {};
    if (!username.trim()) errors.username = ['Username is required'];
    else if (db.users.some((u) => u.username === username.trim())) errors.username = ['Username is already taken'];
    if (password.length < 6) errors.password = ['Password must be at least 6 characters'];
    if (!display_name.trim()) errors.display_name = ['Display name is required'];
    if (Object.keys(errors).length) fail(422, 'Validation failed', errors);

    const user = { id: nextId(db.users), username: username.trim(), password, display_name: display_name.trim(), avatar: { seed: username.trim() }, exp: 0 };
    db.users.push(user);
    return { token: issueToken(user), user: fullUser(user) };
  }),

  login: handler(({ username = '', password = '' } = {}) => {
    const user = db.users.find((u) => u.username === username.trim());
    if (!user || user.password !== password) fail(401, 'Wrong username or password');
    return { token: issueToken(user), user: fullUser(user) };
  }),

  me: handler(() => fullUser(currentUser())),

  updateAvatar: handler((avatar) => {
    const user = currentUser();
    if (!avatar || typeof avatar !== 'object') fail(422, 'Validation failed', { avatar: ['Avatar must be an object'] });
    user.avatar = avatar;
    return fullUser(user);
  }),

  garden: handler(() => {
    const user = currentUser();
    const now = Date.now();
    return db.room_members
      .filter((m) => m.user_id === user.id && m.status !== 'joined')
      .map((m) => db.rooms.find((r) => r.id === m.room_id))
      .filter((room) => room && statusOf(room, now) === 'finished')
      .map((room) => {
        const t = treeStats(room, now);
        return { room_id: room.id, title: room.title, tree_type: room.tree_type, boss_id: room.boss_id, tree_progress: t.tree_progress, bloomed: t.bloomed, finished_at: iso(room.ends_at) };
      })
      .sort((a, b) => b.finished_at.localeCompare(a.finished_at));
  }),

  listRooms: handler(({ status, topic } = {}) => {
    currentUser();
    const now = Date.now();
    return db.rooms
      .map((r) => roomSummary(r, now))
      .filter((r) => !status || r.status === status)
      .filter((r) => !topic || r.topic.toLowerCase().includes(topic.toLowerCase()))
      .sort((a, b) => b.id - a.id);
  }),

  createRoom: handler((payload = {}) => {
    const user = currentUser();
    const { title = '', topic = '', location = null, tree_type, duration_minutes, max_members, boss_id = null } = payload;
    const level = levelOf(user.exp);
    const errors = {};
    if (!title.trim()) errors.title = ['Title is required'];
    if (!topic.trim()) errors.topic = ['Topic is required'];
    if (!(tree_type in TREE_UNLOCKS)) errors.tree_type = ['Unknown tree type'];
    else if (level < TREE_UNLOCKS[tree_type]) errors.tree_type = [`Unlocks at Lv.${TREE_UNLOCKS[tree_type]}`];
    if (!(duration_minutes >= 1 && duration_minutes <= 180)) errors.duration_minutes = ['Must be 1–180 minutes'];
    if (!(max_members >= 2 && max_members <= 10)) errors.max_members = ['Must be 2–10 people'];
    if (boss_id && !db.bosses.some((b) => b.id === Number(boss_id))) errors.boss_id = ['Boss not found'];
    if (Object.keys(errors).length) fail(422, 'Validation failed', errors);

    const now = Date.now();
    const room = {
      id: nextId(db.rooms), host_id: user.id, title: title.trim(), topic: topic.trim(), location: location?.trim() || null,
      tree_type, duration_minutes: Number(duration_minutes), max_members: Number(max_members), status: 'waiting',
      started_at: null, ends_at: null, boss_id: boss_id ? Number(boss_id) : null, members_at_start: 0, created_at: now,
    };
    db.rooms.push(room);
    db.room_members.push({ id: nextId(db.room_members), room_id: room.id, user_id: user.id, status: 'joined', focused_seconds: 0, joined_at: now, left_at: null, claimed_at: null });
    return roomDetail(room, now);
  }),

  getRoom: handler((id) => {
    currentUser();
    return roomDetail(getRoomOr404(id), Date.now());
  }),

  joinRoom: handler((id) => {
    const user = currentUser();
    const room = getRoomOr404(id);
    const now = Date.now();
    if (statusOf(room, now) !== 'waiting') fail(422, 'This room has already started');
    if (membersOf(room.id).some((m) => m.user_id === user.id)) fail(422, 'You are already in this room');
    if (activeMembers(room.id).length >= room.max_members) fail(422, 'Room is full');
    db.room_members.push({ id: nextId(db.room_members), room_id: room.id, user_id: user.id, status: 'joined', focused_seconds: 0, joined_at: now, left_at: null, claimed_at: null });
    return roomDetail(room, now);
  }),

  startRoom: handler((id) => {
    const user = currentUser();
    const room = getRoomOr404(id);
    const now = Date.now();
    if (room.host_id !== user.id) fail(403, 'Only the host can start the room');
    if (statusOf(room, now) !== 'waiting') fail(422, 'Room has already started');
    room.status = 'running';
    room.started_at = now;
    room.ends_at = now + room.duration_minutes * MINUTE_MS;
    room.members_at_start = activeMembers(room.id).length;
    return roomDetail(room, now);
  }),

  leaveRoom: handler((id) => {
    const user = currentUser();
    const room = getRoomOr404(id);
    const now = Date.now();
    const member = membersOf(room.id).find((m) => m.user_id === user.id);
    if (!member) fail(422, 'You are not in this room');
    const status = statusOf(room, now);

    if (status === 'waiting') {
      db.room_members = db.room_members.filter((m) => m !== member);
      if (activeMembers(room.id).length === 0) db.rooms = db.rooms.filter((r) => r !== room);
      return { room: null, exp_gained: 0, user: fullUser(user) };
    }
    if (status === 'finished') fail(422, 'Session is over — claim your fruit instead');
    if (member.status !== 'joined') fail(422, 'You already left this room');

    member.focused_seconds = focusSecondsOf(room, member, now);
    member.status = 'left';
    member.left_at = now;
    const minutes = Math.floor(member.focused_seconds / 60);
    // left before half of the session → -2 EXP (never below 0). Otherwise 1 EXP per minute.
    const early = member.focused_seconds < (room.duration_minutes * 60) / 2;
    const exp_gained = early ? -Math.min(EARLY_LEAVE_PENALTY, user.exp) : minutes;
    user.exp += exp_gained;
    damageBoss(room, minutes, now);
    return { room: roomDetail(room, now), exp_gained, user: fullUser(user) };
  }),

  claimRoom: handler((id) => {
    const user = currentUser();
    const room = getRoomOr404(id);
    const now = Date.now();
    const member = membersOf(room.id).find((m) => m.user_id === user.id);
    if (!member) fail(422, 'You are not in this room');
    if (statusOf(room, now) !== 'finished') fail(422, 'Session is not over yet');
    if (member.status === 'completed') fail(422, 'Already claimed');
    if (member.status !== 'joined') fail(422, 'You left this session early');
    if (now > room.ends_at + CLAIM_WINDOW_MS) fail(422, 'Claim window has closed');

    member.status = 'completed';
    member.focused_seconds = room.duration_minutes * 60;
    member.claimed_at = now;
    const exp_gained = room.duration_minutes + CLAIM_BONUS_EXP;
    user.exp += exp_gained;
    damageBoss(room, room.duration_minutes, now);
    return { room: roomDetail(room, now), exp_gained, user: fullUser(user) };
  }),

  listBosses: handler(() => {
    currentUser();
    return db.bosses.map(bossOut);
  }),

  createBoss: handler(({ name = '', topic = '', max_hp } = {}) => {
    const user = currentUser();
    const errors = {};
    if (!name.trim()) errors.name = ['Name is required'];
    if (!topic.trim()) errors.topic = ['Topic is required'];
    if (!(max_hp >= 50 && max_hp <= 5000)) errors.max_hp = ['HP must be 50–5000'];
    if (Object.keys(errors).length) fail(422, 'Validation failed', errors);
    const boss = { id: nextId(db.bosses), name: name.trim(), topic: topic.trim(), max_hp: Number(max_hp), current_hp: Number(max_hp), created_by: user.id, defeated_at: null };
    db.bosses.push(boss);
    return bossOut(boss);
  }),

  getBoss: handler((id) => {
    currentUser();
    const boss = db.bosses.find((b) => b.id === Number(id));
    if (!boss) fail(404, 'Boss not found');
    return bossOut(boss);
  }),
};

// ---------- dev helpers ----------
export const mockDebug = {
  /** Wipe everything back to the seed data. */
  reset() {
    db = seed();
    save();
  },
  /** End a running room right now (to test the claim screen). */
  endRoomNow(id) {
    const room = getRoomOr404(id);
    if (room.status !== 'running') fail(422, 'Room is not running');
    const now = Date.now();
    room.started_at = now - room.duration_minutes * MINUTE_MS;
    room.ends_at = now;
    save();
  },
};
