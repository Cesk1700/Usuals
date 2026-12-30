// The Usuals arcade: serves the page and runs every table. No database: tables, looks and wins live in memory.
'use strict';
const zlib = require('zlib'), crypto = require('crypto'), http = require('http'), fs = require('fs'), path = require('path'), { WebSocketServer } = require('ws');
const { Usuals: U } = require('./games.js'), _more = require('./more.js'), { Av } = require('./avatar.js'), { Daily } = require('./daily.js'), { Social } = require('./social.js'), { lookup, can } = require('./lookup.js');
const FILES = Object.fromEntries(['avatar', 'data', 'games', 'more', 'motion', 'scenes', 'extras', 'map', 'globe', 'daily', 'social', 'live', 'app'].map(f => [`/${f}.js`, 'text/javascript']));   // the question banks stay on the server, so nobody can peek
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('<script src="avatar.js">', '<script>window.USUALS_ONLINE=1</script><script src="avatar.js">');
const pack = (body, type) => { const b = Buffer.from(body); return { b, z: zlib.gzipSync(b, { level: 9 }), type, tag: '"' + crypto.createHash('sha1').update(b).digest('base64url').slice(0, 16) + '"' }; };
const cache = Object.fromEntries(Object.keys(FILES).map(f => [f, pack(fs.readFileSync(path.join(__dirname, f)), FILES[f])])); for (const f of (fs.existsSync(path.join(__dirname, 'img')) ? fs.readdirSync(path.join(__dirname, 'img')) : [])) if (/^[a-z0-9-]+\.webp$/.test(f)) { const b = fs.readFileSync(path.join(__dirname, 'img', f)); cache['/img/' + f] = { b, type: 'image/webp', tag: '"' + crypto.createHash('sha1').update(b).digest('base64url').slice(0, 16) + '"' }; }
cache['/'] = cache['/index.html'] = pack(page, 'text/html');
const missing = new Map();                                                   // answers nobody could place, with how often: see /missing

const server = http.createServer((q, s) => {
  const p = q.url.split('?')[0];
  if (p === '/healthz' || p === '/ping') { s.writeHead(200, { 'content-type': 'text/plain' }); return s.end('ok'); }
  if (p === '/missing') { s.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex' }); return s.end([...missing].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n}\t${k}`).join('\n') || 'Nothing yet'); }
  const f = Object.prototype.hasOwnProperty.call(cache, p) && cache[p]; if (f) { const h = { 'content-type': f.z ? f.type + '; charset=utf-8' : f.type, 'cache-control': f.z ? 'no-cache' : 'public, max-age=86400', etag: f.tag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff' }; if (q.headers['if-none-match'] === f.tag) { s.writeHead(304, h); return s.end(); } const z = f.z && /\bgzip\b/.test(q.headers['accept-encoding'] || ''); if (z) h['content-encoding'] = 'gzip'; s.writeHead(200, h); return s.end(q.method === 'HEAD' ? undefined : z ? f.z : f.b); }
  s.writeHead(404); s.end('Not found');
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1200000 });
const rooms = new Map(), looks = {}, wins = {}, memory = {}, ledger = {}, dayRuns = new Map(), socks = new Set();
const send = (w, o) => { if (w.readyState === 1) w.send(JSON.stringify(o)); };
const isCrew = m => Av.CREW.some(c => c.id === m);
let dirty = true;
const today = () => U.dayNo(Date.now()), recent = () => { const t = today(); return Object.fromEntries(Object.entries(ledger).filter(([d]) => +d > t - 9)); };
const base = () => ({ t: 'home', online: socks.size, looks, wins, led: recent() });
/* Every table with somebody at it, and first of all the ones where this person still has a seat. */
const tables = w => [...rooms.values()].map(r => { const q = w.who && r.seatFor(w.who), mine = !!(q && r.game && r.game.ids.includes(q.id)), on = r.players.filter(p => !p.bot && p.on); return { r, mine, on, q }; }).filter(x => x.mine || x.on.length).sort((a, b) => b.mine - a.mine || b.r.touched - a.r.touched).slice(0, 8)
  .map(({ r, mine, on, q }) => ({ code: r.code, host: (on[0] ? (on.find(p => p.id === r.host) || on[0]).name : ''), n: on.length, who: on.map(p => p.name).slice(0, 8), game: r.game ? r.game.key : null, mine, has: mine ? r.standing(q.id) : '', seat: !r.game || r.players.some(p => p.bot && r.game.ids.includes(p.id) && r.alive(p.id)) || (!!U.GAMES[r.game.key].late && r.players.length < 8), full: r.players.length >= 8 && !r.players.some(p => p.bot) }));
/* A game in progress is also kept, sealed, by the phones of the people playing it. If this server sleeps or is redeployed, the first one back hands it over and everybody's chips are where they were.
   It is encrypted, so nobody can read the others' cards in it or edit their own stack. */
const KEY = crypto.createHash('sha256').update('usuals:' + (process.env.TABLE_KEY || process.env.RENDER_SERVICE_ID || 'at home')).digest();
const seal = r => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv), b = Buffer.concat([c.update(zlib.gzipSync(JSON.stringify({ ...r.toJSON(), at: Date.now() }))), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64'); };
const unseal = (x, code) => { try { if (typeof x !== 'string' || x.length > 900000) return null; const b = Buffer.from(x, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); const o = JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(b.subarray(28)), d.final()]), { maxOutputLength: 8e6 })); return o.code === code && o.game && U.GAMES[o.game.key] && Date.now() - o.at < 48 * 36e5 ? o : null; } catch (e) { return null; } };
const keep = r => { if (r.kept === r.rev) return; r.kept = r.rev; const o = { t: 'save', c: r.code, b: r.game ? seal(r) : null }; if (!o.b && !r.sealed) return; r.sealed = !!o.b; for (const w of socks) if (w.room === r) send(w, o); };
const newCode = () => { const A = 'BCDFGHJKLMNPQRSTVWXZ'; let c; do c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); while (rooms.has(c)); return c; };
const noted = (i, x) => { const k = U.Data().deep[i][0] + '\t' + x; if (missing.size < 3000 || missing.has(k)) missing.set(k, (missing.get(k) || 0) + 1); };
const soc = Social.fresh(), tell = o => { if (Social.some(o)) { dirty = true; for (const w of socks) send(w, { t: 'soc', ...o }); } };
const wire = r => { r.memory = memory; r.onMatch = (room, res, fx) => { const q = Social.record(room, res, fx); if (q) tell(Social.merge(soc, { h: [q] })); }; r.onWin = x => { if (isCrew(x.member)) { wins[x.member] = (wins[x.member] || 0) + 1; dirty = true; } };
  r.onUnknown = (room, i, x, id, miss) => { if (!can(i)) return noted(i, x); miss.w = 1; lookup(i, x).then(a => { miss.w = 0; const g = room.game; if (a && g && g.key === 'deep' && U.GAMES.deep.found(g.st, i, id, x, a)) room.bump(); else { if (!a) noted(i, x); room.bump(); } flush(room); }).catch(() => { miss.w = 0; }); }; return r; };
const drop = (w, gone) => { const r = w.room; if (!r) return; w.room = null; if (![...socks].some(o => o !== w && o.pid === w.pid && o.room === r)) r.leave(w.pid, gone); dirty = true; };
const enter = (w, r, prof) => { if (w.room && w.room !== r) drop(w, true); w.pid = prof.id; w.who = prof; const e = r.join(prof); if (e) return send(w, { t: 'err', m: e, gone: 1 }); r.looks = looks; const p = r.p(prof.id); if (p) p.left = false; w.room = r; w.seen = -1; r.kept = -1; dirty = true; flush(r); };

wss.on('connection', w => {
  socks.add(w); w.alive = true; w.n = 0; dirty = true;
  w.on('pong', () => w.alive = true); w.on('error', () => {});
  w.on('close', () => { socks.delete(w); drop(w, false); dirty = true; });
  w.on('message', d => {
    if (++w.n > 40) return; let m; try { m = JSON.parse(d); } catch (e) { return; } if (!m || typeof m !== 'object') return;
    try {
      if (m.t === 'hello') { const key = isCrew(m.member) ? m.member : String(m.id || '').slice(0, 40); if (key && Array.isArray(m.seen)) { const S = memory[key] || (memory[key] = new Set()); for (const x of m.seen.slice(-9000)) if (typeof x === 'string' && x.length < 12) S.add(x); } if (isCrew(m.member)) { if (!looks[m.member] && m.looks && m.looks[m.member]) looks[m.member] = Av.clean(m.looks[m.member]); if (Number.isInteger(m.wins) && m.wins > 0 && m.wins < 10000) wins[m.member] = Math.max(wins[m.member] || 0, m.wins); } Daily.merge(ledger, m.led, today(), isCrew); { const got = Social.merge(soc, m.soc); send(w, { t: 'soc', h: soc.h, n: soc.n }); if (Social.some(got)) for (const o of socks) if (o !== w) send(o, { t: 'soc', ...got }); } const pid = String(m.id || ''); w.who = U.profile({ id: pid, member: m.member, name: m.name }); send(w, { ...base(), tables: tables(w) }); if (!w.room && pid) for (const r of rooms.values()) { const p = r.players.find(q => q.id === pid && !q.bot && !q.left); if (p) { enter(w, r, { id: p.id, name: p.name, member: p.member, look: p.look }); break; } } dirty = true; }
      if (m.t === 'look') { const p = U.profile(m.prof); w.who = p; if (isCrew(p.member)) looks[p.member] = p.look; if (w.room && w.pid === p.id) { const q = w.room.p(p.id); if (q) { q.look = p.look; if (!w.room.game) { q.member = p.member; q.name = p.name; } w.room.bump(); } } dirty = true; }
      if (m.t === 'nick') tell(Social.merge(soc, { n: { [String(m.m)]: { n: m.n, by: m.by, t: Date.now() } } }));
      if (m.t === 'open' && rooms.size < 300) { const p = U.profile(m.prof); if (!p.id) return; const r = new U.Room(newCode()); wire(r); rooms.set(r.code, r); enter(w, r, p); }
      if (m.t === 'join') { const p = U.profile(m.prof), code = String(m.code || '').toUpperCase(); let r = rooms.get(code); if (!p.id) return;
        const old = m.save && (!r || (r.back && !r.game)) ? unseal(m.save, code) : null;
        if (old && (r || rooms.size < 300)) { const n = wire(new U.Room(code, old)).wake(Date.now()); rooms.set(code, n); if (r) { const at = [...socks].filter(o => o.room === r && o.who); for (const o of at) { o.room = null; enter(o, n, o.who); } } r = n; }   // the server slept or was redeployed: everything is back where it was
        if (!r && m.back && /^[A-Z]{4}$/.test(code) && rooms.size < 300) { r = new U.Room(code); wire(r); r.back = true; rooms.set(code, r); }   // same, but between games
        if (!r) return send(w, { t: 'err', m: 'No table with that code', gone: 1 }); enter(w, r, p); }
      if (m.t === 'day' && Daily.LIST[m.g]) {                                // open a challenge, or pick it up where they left off
        const p = U.profile(m.prof), who = isCrew(p.member) ? p.member : p.id, k = [today(), who, m.g].join('|'); if (!who) return; let s = dayRuns.get(k); if (!s) dayRuns.set(k, s = Daily.open(m.g, today(), m.acts)); w.day = { s, who, id: p.id }; score(w.day); send(w, { t: 'day', s: Daily.view(s, p.id) });
      }
      if (m.t === 'da' && w.day && w.day.s.g === m.g) { const { s, who, id } = w.day, r = Daily.act(s, m.a); if (r === 1) { score(w.day); const ms = s.g === 'dive' && s.st.miss, i = ms && m.a.t === 'say' && s.st.ph === 'ask' ? Daily.LIST.dive.make(s.day).ps[s.st.i] : -1;
        if (i >= 0) { if (can(i)) { const x = ms.x; ms.w = 1; lookup(i, x).then(a => { ms.w = 0; if (!a) noted(i, x); const act = a && { t: 'found', x, n: a.name }, got = act && s.st.miss === ms && Daily.act(s, act) === 1; if (w.day && w.day.s === s) { if (got) score(w.day); send(w, { t: 'day', s: Daily.view(s, id), a: got ? act : null }); } }).catch(() => { ms.w = 0; }); } else noted(i, ms.x); }
        send(w, { t: 'day', s: Daily.view(s, id) }); const S = memory[who] || (memory[who] = new Set()), q = Daily.view(s, id).v.id; if (q) S.add(q); } else send(w, { t: 'derr', m: r || 'That didn’t work' }); }
      if (m.t === 'leave') { const r = w.room || rooms.get(String(m.code || '').toUpperCase()), id = w.room ? w.pid : w.who && w.who.id; if (r && w.room) drop(w, true); else if (r && id) r.leave(id, true); if (r) { flush(r); keep(r); } send(w, { t: 'bye' }); dirty = true; }
      if (m.t === 'r' && w.room) { w.room.act(w.pid, m.m, Date.now()); flush(w.room); }
    } catch (e) { console.error(e); }
  });
});
const score = ({ s, who }) => { if (s.st.over && isCrew(who) && Daily.note(ledger, s.day, who, s.g, s.st.pts)) dirty = true; };
setInterval(() => { for (const k of dayRuns.keys()) if (+k.split('|')[0] < today() - 1) dayRuns.delete(k); }, 36e5);
let beat = 0;
function flush(r) { for (const w of socks) if (w.room === r && w.seen !== r.rev) { w.seen = r.rev; send(w, { t: 'room', v: r.view(w.pid, Date.now()) }); } }
/* The longest lists take a moment to index on a small machine, so each one is opened in the pause before it is needed, not on somebody's answer. */
const warm = r => { const g = r.game, s = g && g.key === 'deep' && g.st; if (!s || !s.ps) return; const i = s.ps[s.ph === 'show' ? s.i + 1 : s.i]; if (i === undefined || r.warmed === i || s.ph === 'ask') return; r.warmed = i; setImmediate(() => { try { U.dive(i, 'zzqx'); } catch (e) { console.error(e); } }); };
setInterval(() => { const now = Date.now(); for (const [c, r] of rooms) { try { r.tick(now); flush(r); warm(r); } catch (e) { console.error(e); r.game = null; r.tell('That game fell over. Pick another'); r.bump(); } if (!r.players.some(p => p.on && !p.bot) && now - r.touched > (r.game ? 24 * 36e5 : 20 * 60e3)) rooms.delete(c); } }, 200);
setInterval(() => { for (const w of socks) w.n = 0; if (++beat % 5 === 0) dirty = true; if (dirty) { dirty = false; const h = base(); for (const w of socks) send(w, { ...h, tables: tables(w) }); } }, 1000);
setInterval(() => { for (const r of rooms.values()) try { keep(r); } catch (e) { console.error(e); } }, 4000);
setInterval(() => { for (const w of socks) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 30000);
/* Optional: with a disk attached (set DATA_DIR to its path) looks, wins, daily scores and seen questions survive a restart too. */
const DISK = process.env.DATA_DIR && path.join(process.env.DATA_DIR, 'usuals.json');
if (DISK) { try { const o = JSON.parse(fs.readFileSync(DISK, 'utf8')); Object.assign(looks, o.looks); Object.assign(wins, o.wins); Object.assign(ledger, o.ledger); Social.merge(soc, o.soc); for (const [k, n] of o.missing || []) missing.set(k, n); for (const k in o.memory || {}) memory[k] = new Set(o.memory[k]); } catch (e) {} }
const save = () => { if (!DISK) return; try { fs.writeFileSync(DISK + '.tmp', JSON.stringify({ looks, wins, ledger, soc: { h: soc.h, n: soc.n }, missing: [...missing], memory: Object.fromEntries(Object.entries(memory).map(([k, v]) => [k, [...v].slice(-9000)])) })); fs.renameSync(DISK + '.tmp', DISK); } catch (e) { console.error('Could not save', e.message); } };
if (DISK) setInterval(save, 60e3).unref();
let closing = false; const bye = () => { if (closing) return; closing = true; save(); for (const r of rooms.values()) try { keep(r); } catch (e) {} for (const w of socks) w.close(1012, 'restarting'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); };
process.on('SIGTERM', bye); process.on('SIGINT', bye); process.on('uncaughtException', e => console.error(e)); process.on('unhandledRejection', e => console.error(e));
server.keepAliveTimeout = 65000; server.headersTimeout = 66000;
server.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Usuals😘🌹 on port ' + (process.env.PORT || 3000)));
