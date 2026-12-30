// 13클루 온라인 서버 — Cloudflare Pages Functions + D1
// 방 상태 전체는 서버에만 있고, 각 사람에게는 그 사람이 볼 수 있는 카드만 보냅니다.
import * as E from '../../public/engine.js';

const ROOM_TTL = 3 * 24 * 3600 * 1000; // 3일 동안 아무도 안 쓴 방은 지웁니다
let tableReady = false;

class HttpError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

async function ensureTable(db) {
  if (tableReady) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS games (code TEXT PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL, updated INTEGER NOT NULL)').run();
  tableReady = true;
}
async function load(db, code) {
  const row = await db.prepare('SELECT data, ver FROM games WHERE code = ?').bind(code).first();
  return row ? { room: JSON.parse(row.data), ver: row.ver } : null;
}
// 낙관적 잠금: 읽은 버전이 그대로일 때만 저장, 아니면 다시 시도
async function mutate(db, code, fn) {
  for (let i = 0; i < 5; i++) {
    const cur = await load(db, code);
    if (!cur) throw new HttpError('그런 방이 없습니다. 코드를 확인해 주세요.', 404);
    const room = cur.room;
    const out = fn(room);
    const res = await db.prepare('UPDATE games SET data = ?, ver = ver + 1, updated = ? WHERE code = ? AND ver = ?')
      .bind(JSON.stringify(room), Date.now(), code, cur.ver).run();
    if (res.meta.changes === 1) return { room, ver: cur.ver + 1, out };
  }
  throw new HttpError('동시에 여러 요청이 몰렸습니다. 다시 눌러 주세요.', 409);
}
const cleanName = n => {
  const v = String(n || '').replace(/\s+/g, ' ').trim().slice(0, 12);
  if (!v) throw new HttpError('이름을 적어 주세요.');
  return v;
};
const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

function viewOf(room, token, ver) {
  const seat = room.seats.findIndex(s => s.t === token);
  return {
    ver, code: room.code, phase: room.phase, opts: room.opts,
    seat, isHost: !!token && room.host === token,
    hostSeat: room.seats.findIndex(s => s.t === room.host),
    hostName: (room.seats.find(s => s.t === room.host) || {}).name || '',
    seats: room.seats.map(s => s.name),
    picked: (room.picks || []).map(Boolean),
    state: room.state ? E.viewFor(room.state, seat) : null
  };
}

function act(room, token, a) {
  const seat = room.seats.findIndex(s => s.t === token);
  const isHost = room.host === token;
  switch (a && a.a) {
    case 'leave':
      if (room.phase !== 'lobby') throw new HttpError('게임 중에는 나갈 수 없습니다.');
      if (seat < 0) return;
      room.seats.splice(seat, 1);
      if (isHost) room.host = room.seats[0] ? room.seats[0].t : null;
      return;
    case 'start': {
      if (!isHost) throw new HttpError('방장만 시작할 수 있습니다.');
      if (room.phase !== 'lobby') throw new HttpError('이미 시작했습니다.');
      if (room.seats.length < 2) throw new HttpError('2명 이상 필요합니다.');
      room.state = E.startState(room.seats.map(s => ({ name: s.name })), room.opts);
      room.phase = room.state.phase;
      room.picks = room.seats.map(() => null);
      return;
    }
    case 'pick': {
      if (room.phase !== 'pick') throw new HttpError('지금은 카드를 고르는 단계가 아닙니다.');
      if (seat < 0) throw new HttpError('이 게임의 참가자가 아닙니다.');
      if (!E.validPick(room.state.hands[seat], a.cards)) throw new HttpError('인물·장소·흉기를 한 장씩 고르세요.');
      room.picks[seat] = a.cards.slice();
      if (room.picks.every((p, i) => E.validPick(room.state.hands[i], p))) {
        room.state = E.finalize(room.state, room.picks);
        room.phase = 'play';
      }
      return;
    }
    case 'again':
    case 'abort':
      if (!isHost) throw new HttpError('방장만 할 수 있습니다.');
      room.phase = 'lobby'; room.state = null; room.picks = [];
      return;
    default:
      if (room.phase !== 'play') throw new HttpError('게임이 진행 중이 아닙니다.');
      if (seat < 0) throw new HttpError('이 게임의 참가자가 아닙니다.');
      room.state = E.apply(room.state, seat, a);
      room.phase = room.state.phase;
  }
}


// ===== 교사(관리자) 모드: ADMIN_KEY 비밀값을 아는 사람만 모든 방의 모든 카드를 봅니다 =====
async function adminRoute(request, env, db, path) {
  if (!env.ADMIN_KEY) throw new HttpError('관리자 비밀번호가 아직 설정되지 않았습니다. Cloudflare 프로젝트 설정에서 ADMIN_KEY를 추가한 뒤 다시 배포해 주세요.', 503);
  const key = request.headers.get('x-admin-key') || '';
  if (key !== env.ADMIN_KEY) throw new HttpError('관리자 비밀번호가 맞지 않습니다.', 401);
  const strip = (room, updated) => ({
    code: room.code, created: room.created, updated, phase: room.phase, opts: room.opts,
    hostSeat: room.seats.findIndex(s => s.t === room.host),
    seats: room.seats.map(s => s.name), picked: (room.picks || []).map(Boolean), state: room.state
  });
  if (request.method === 'GET' && path === 'admin/rooms') {
    const hours = Math.min(Math.max(Number(new URL(request.url).searchParams.get('hours')) || 12, 1), 72);
    const { results } = await db.prepare('SELECT data, updated FROM games WHERE updated > ? ORDER BY updated DESC LIMIT 60').bind(Date.now() - hours * 3600 * 1000).all();
    return json({ now: Date.now(), rooms: results.map(r => strip(JSON.parse(r.data), r.updated)) });
  }
  if (request.method === 'POST' && path === 'admin/act') {
    const body = await request.json().catch(() => ({}));
    const code = cleanCode(body.code);
    if (body.a === 'delete') { await db.prepare('DELETE FROM games WHERE code = ?').bind(code).run(); return json({ ok: true }); }
    if (body.a === 'reset') {
      await mutate(db, code, room => { room.phase = 'lobby'; room.state = null; room.picks = []; });
      return json({ ok: true });
    }
    throw new HttpError('알 수 없는 관리자 명령입니다.');
  }
  throw new HttpError('없는 주소입니다.', 404);
}

export async function onRequest({ request, env, params }) {
  if (!env.DB) return json({ error: '서버에 데이터베이스가 연결되지 않았습니다. Cloudflare에서 D1 바인딩(이름: DB)을 추가한 뒤 다시 배포해 주세요.' }, 500);
  const db = env.DB;
  const path = [].concat(params.path || []).join('/');
  try {
    await ensureTable(db);
    if (path.startsWith('admin/')) return await adminRoute(request, env, db, path);
    if (request.method === 'GET' && path === 'state') {
      const u = new URL(request.url);
      const code = cleanCode(u.searchParams.get('code'));
      const token = u.searchParams.get('token') || '';
      const since = Number(u.searchParams.get('v')) || 0;
      const cur = await load(db, code);
      if (!cur) throw new HttpError('그런 방이 없습니다. 코드를 확인해 주세요.', 404);
      if (cur.ver === since) return json({ same: true, ver: cur.ver });
      return json(viewOf(cur.room, token, cur.ver));
    }
    if (request.method !== 'POST') throw new HttpError('지원하지 않는 요청입니다.', 405);
    const body = await request.json().catch(() => ({}));

    if (path === 'create') {
      const name = cleanName(body.name);
      const now = Date.now();
      if (Math.random() < 0.2) await db.prepare('DELETE FROM games WHERE updated < ?').bind(now - ROOM_TTL).run();
      const token = crypto.randomUUID();
      const opts = { secret: !!body.secret, deal: body.deal === 'pick' ? 'pick' : 'random' };
      const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      for (let i = 0; i < 8; i++) {
        const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % 32]).join('');
        const room = { code, created: now, host: token, phase: 'lobby', opts, seats: [{ t: token, name }], picks: [], state: null };
        const r = await db.prepare('INSERT OR IGNORE INTO games (code, data, ver, updated) VALUES (?, ?, 1, ?)').bind(code, JSON.stringify(room), now).run();
        if (r.meta.changes === 1) return json({ code, token });
      }
      throw new HttpError('방 코드를 만들지 못했습니다. 다시 시도해 주세요.', 500);
    }

    if (path === 'join') {
      const code = cleanCode(body.code);
      const name = cleanName(body.name);
      const { out } = await mutate(db, code, room => {
        const mine = body.token && room.seats.find(s => s.t === body.token);
        if (mine) { mine.name = name; return mine.t; }
        if (room.phase !== 'lobby') throw new HttpError('이미 시작한 수사라 참가할 수 없습니다. 방장에게 "처음부터"를 눌러 달라고 하세요.');
        if (room.seats.length >= 6) throw new HttpError('자리가 다 찼습니다 (최대 6명).');
        const token = crypto.randomUUID();
        room.seats.push({ t: token, name });
        if (!room.host) room.host = token;
        return token;
      });
      return json({ code, token: out });
    }

    if (path === 'act') {
      const code = cleanCode(body.code);
      const token = String(body.token || '');
      const { room, ver } = await mutate(db, code, room => act(room, token, body.act));
      return json(viewOf(room, token, ver));
    }

    throw new HttpError('없는 주소입니다.', 404);
  } catch (e) {
    return json({ error: e.message || '알 수 없는 오류가 났습니다.' }, e.status || 400);
  }
}
