/* The Usuals: seven daily challenges. Everyone gets the same ones, once each, and they change at midnight UTC.
   A challenge is worked out from the day and the list of moves made so far, so it can be picked up
   again anywhere just by replaying the moves. The browser runs this for solo play, the server for everyone else. */
(function (root) {
'use strict';
const U = root.Usuals || require('./games.js').Usuals, { seeded, hash, norm, lev } = U, D = () => U.Data().daily;
const int = v => Number.isInteger(v) ? v : -1, salt = s => parseInt(hash(s), 36) | 0;
const perm = (n, s) => { const a = [...Array(n).keys()], r = seeded(salt(s)); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const mixed = (a, s) => perm(a.length, s).map(i => a[i]);
const turn = (n, day, k, s) => { const per = Math.floor(n / k), p = perm(n, s), o = day % per * k; return p.slice(o, o + k); };   // k things a day, none twice until all have been used
const memo = f => { const m = new Map(); return day => { if (!m.has(day)) { m.set(day, f(day)); if (m.size > 6) m.delete(m.keys().next().value); } return m.get(day); }; };

/* ---------- Daily Dive ---------- */
const dive = {
  name: 'Daily Dive', max: 100, make: memo(day => ({ ps: U.dailyPrompts(day) })),
  init: () => ({ i: 0, ph: 'ask', sc: 0, grid: [], ans: null, miss: null, log: [] }),
  act(P, st, a) {
    if (st.ph === 'show' && a.t === 'go') { if (st.i >= 6) { st.over = 1; st.pts = Math.round(st.sc / 7); } else { st.i++; st.ph = 'ask'; st.ans = st.miss = null; } return 1; }
    if (st.ph !== 'ask') return; const end = r => { st.ans = r; st.sc += r ? r.pts : 0; st.grid.push(r ? r.tier : -1); st.log.push(r ? [r.name, r.pts, r.tier] : [st.miss ? st.miss.x : '', 0, -1]); st.ph = 'show'; return 1; };
    if (a.t === 'late') return end(null);
    if (a.t === 'found' && typeof a.x === 'string' && typeof a.n === 'string' && st.miss && st.miss.x === a.x) return end({ name: a.n.slice(0, 60), tier: 5, pts: U.TIERS[5][0], k: -1 });   // written by the server when the wider web knows it
    if (a.t === 'say' && typeof a.x === 'string') { const x = a.x.trim().slice(0, 50); if (!x) return; const r = U.dive(P.ps[st.i], x); if (r) return end(r); st.miss = { x, k: (st.miss ? st.miss.k : 0) + 1 }; return 1; }
  },
  view(P, st, me) { const L = U.listOf(P.ps[st.i]), show = st.ph === 'show', by = v => ({ [me]: v }); return { ph: st.ph, i: st.i, n: 7, daily: 1, q: L.q, id: 'd' + hash(L.q), cat: L.c, size: L.names.length, mil: L.mil.length, sc: by(st.sc), grid: by(st.grid), mine: st.ans ? st.ans.name : null, miss: st.miss, done: [], rdy: [], ans: show && st.ans ? by({ x: st.ans.name, r: st.ans }) : {}, wrong: show && !st.ans && st.miss ? by(st.miss.x) : {}, could: show ? U.could(P.ps[st.i]) : null, len: 25000 }; },
  end: (P, st) => ({ head: `${(st.sc * 10).toLocaleString('en')} m of 7,000`, grid: st.grid, recap: st.log.map((l, i) => { const L = U.listOf(P.ps[i]); return { q: L.q.replace(/^Name /, ''), a: l[0], pts: l[1], tier: l[2], top: L.names[L.gem], n: L.names.length }; }), share: st.grid.map(g => g < 0 ? '⬜' : ['🟦', '🟧', '🟩', '🔵', '🟤', '🟪', '⭐', '💎'][g]).join('') }),
};

/* ---------- Five Letters ---------- */
let W = null; const words = () => W || (W = { ans: D().ans.split(' '), all: new Set((D().ans + ' ' + D().allow).split(' ')) });
const mark = (g, w) => { const m = [0, 0, 0, 0, 0], left = {}; for (let i = 0; i < 5; i++) if (g[i] === w[i]) m[i] = 2; else left[w[i]] = (left[w[i]] || 0) + 1; for (let i = 0; i < 5; i++) if (!m[i] && left[g[i]]) { m[i] = 1; left[g[i]]--; } return m; };
const word = {
  name: 'Five Letters', max: 100, make: memo(day => ({ w: words().ans[turn(words().ans.length, day, 1, 'word')[0]] })), init: () => ({ g: [] }),
  act(P, st, a) { if (a.t !== 'word' || typeof a.x !== 'string') return; const x = a.x.toLowerCase(); if (!/^[a-z]{5}$/.test(x) || !words().all.has(x)) return 'Not in the word list'; if (st.g.includes(x)) return 'You’ve tried that one'; st.g.push(x); if (x === P.w) { st.over = 1; st.pts = [100, 100, 90, 80, 70, 60][st.g.length - 1]; } else if (st.g.length >= 6) { st.over = 1; st.pts = 0; } return 1; },
  view: (P, st) => ({ g: st.g.map(x => [x, mark(x, P.w)]), w: st.over ? P.w : null }),
  end: (P, st) => ({ head: st.pts ? `Got it in ${st.g.length}` : `It was ${P.w.toUpperCase()}`, share: st.g.map(x => mark(x, P.w).map(m => ['⬜', '🟨', '🟩'][m]).join('')).join('\n') }),
};

/* ---------- Ten of the Day ---------- */
const ten = {
  name: 'Ten of the Day', max: 100,
  make: memo(day => { const qs = [['mix', 3], ['geo', 2], ['history', 2], ['football', 1], ['movies', 1], ['rap', 1]].flatMap(([b, k]) => { const all = U.bankOf(b).filter(q => U.reserved(q) && q.q.length < 125 && !/^\w+[^:]*: *Which one of/.test(q.q)); return turn(all.length, day, k, 'ten' + b).map(i => all[i]); }); return { qs: mixed(qs, 'tenorder' + day).map((q, i) => ({ ...q, opts: q.k === 'year' ? [q.a, ...q.w].sort() : mixed([q.a, ...q.w], 'opt' + day + i) })) }; }),
  init: () => ({ i: 0, ph: 'ask', hits: [], pick: -1 }),
  act(P, st, a) { if (st.ph === 'ask' && (a.t === 'pick' || a.t === 'late')) { const k = a.t === 'late' ? -1 : int(a.k); if (a.t === 'pick' && !(k >= 0 && k < 4)) return; st.pick = k; st.hits.push(k >= 0 && P.qs[st.i].opts[k] === P.qs[st.i].a ? 1 : 0); st.ph = 'show'; return 1; } if (st.ph === 'show' && a.t === 'go') { if (st.i >= 9) { st.over = 1; st.pts = 10 * st.hits.reduce((x, y) => x + y, 0); } else { st.i++; st.ph = 'ask'; st.pick = -1; } return 1; } },
  view(P, st) { const q = P.qs[st.i]; return { ph: st.ph, i: st.i, n: 10, q: q.q, im: q.im || null, id: q.id, opts: q.opts, pick: st.pick, ok: st.ph === 'show' ? q.opts.indexOf(q.a) : -1, hits: st.hits, len: 20000 }; },
  end: (P, st) => ({ head: `${st.pts / 10} out of 10`, share: st.hits.map(h => h ? '🟩' : '⬜').join('') }),
};

/* ---------- Common Ground: sixteen things, four links ---------- */
const clash = (a, b) => { const A = new Set(a[1].map(norm)); return b[1].some(x => A.has(norm(x))) || a[0] === b[0]; };
const groups = {
  name: 'Common Ground', max: 100,
  make: memo(day => {
    const G = D().groups, per = Math.floor(G.length / 4) - 8, left = perm(G.length, 'groups'); let out;
    for (let d = 0; d <= day % per; d++) { out = []; for (let n = 0; n < left.length && out.length < 4;) { const g = G[left[n]]; if (out.some(o => clash(o, g) || (g[2] !== 'h' && ('ds'.includes(g[2]) ? 'ds'.includes(o[2]) : o[2] === g[2])))) n++; else { out.push(g); left.splice(n, 1); } } }
    const gs = out.map((g, i) => ({ t: g[0], it: mixed(g[1].filter(x => !out.some(o => o !== g && o[1].some(y => norm(y) === norm(x)))), 'pick' + day + i).slice(0, 4) })); return { gs, all: mixed(gs.flatMap(g => g.it), 'tiles' + day) };
  }),
  init: () => ({ got: [], bad: 0, log: [], tried: [] }),
  act(P, st, a) {
    if (a.t !== 'group' || !Array.isArray(a.x) || a.x.length !== 4) return; const x = [...new Set(a.x.map(int))].sort((p, q) => p - q); if (x.length !== 4 || x.some(i => i < 0 || i > 15 || st.got.some(g => P.gs[g].it.includes(P.all[i])))) return; const key = x.join(); if (st.tried.includes(key)) return 'You’ve tried those four';
    const own = x.map(i => P.gs.findIndex(g => g.it.includes(P.all[i]))); st.log.push(own); st.tried.push(key); const n = Math.max(...own.map(o => own.filter(q => q === o).length)); if (n === 4) st.got.push(own[0]); else st.bad++; st.near = n === 3 ? 1 : 0;
    if (st.got.length === 4) { st.over = 1; st.pts = 100 - 15 * st.bad; } else if (st.bad >= 4) { st.over = 1; st.pts = 10 * st.got.length; } return 1;
  },
  view: (P, st) => ({ all: P.all, got: (st.over ? st.got.concat([0, 1, 2, 3].filter(i => !st.got.includes(i))) : st.got).map(g => ({ g, t: P.gs[g].t, it: P.gs[g].it, own: st.got.includes(g) })), bad: st.bad, near: st.near, k: st.log.length }),
  end: (P, st) => ({ head: st.got.length === 4 ? (st.bad ? `Solved with ${st.bad} mistake${st.bad > 1 ? 's' : ''}` : 'Solved without a mistake') : `Found ${st.got.length} of 4`, share: st.log.map(l => l.map(g => ['🟦', '🟧', '🟩', '🟪'][g]).join('')).join('\n') }),
};

/* ---------- Line-Up: put eight cards in order, one at a time ---------- */
const far = (o, v, c) => c.every(x => typeof v === 'number' && (o === 2 || o === 3 ? Math.max(x[1], v) / Math.max(1, Math.min(x[1], v)) > 1.22 : x[1] !== v));
const order = {
  name: 'Line-Up', max: 100,
  make: memo(day => { const O = D().orders, o = day % O.length, [q, lo, hi, L] = O[o], wk = Math.floor(day / O.length), per = Math.max(1, Math.floor(L.length / 24)), p = perm(L.length, 'order' + o + '-' + Math.floor(wk / per)), pool = p.filter((_, i) => i % per === wk % per).concat(p), c = []; for (const i of pool) { if (c.length >= 8) break; const x = L[i]; if (!c.includes(x) && far(o, x[1], c)) c.push(x); } return { q, lo, hi, c }; }),
  init: () => ({ row: [0], n: 1, hits: [] }),
  act(P, st, a) { const at = int(a.at); if (a.t !== 'put' || at < 0 || at > st.row.length) return; const v = P.c[st.n][1]; let r = 0; while (r < st.row.length && P.c[st.row[r]][1] < v) r++; st.hits.push(at === r ? 1 : 0); st.row.splice(r, 0, st.n); st.n++; if (st.n >= 8) { st.over = 1; st.pts = Math.round(100 * st.hits.reduce((x, y) => x + y, 0) / 7); } return 1; },
  view: (P, st) => ({ q: P.q, lo: P.lo, hi: P.hi, row: st.row.map(i => ({ i, t: P.c[i][0], v: P.c[i][2], ok: i ? st.hits[i - 1] : 2 })), next: st.over ? null : P.c[st.n][0], n: st.n, hits: st.hits }),
  end: (P, st) => ({ head: `${st.hits.reduce((x, y) => x + y, 0)} of 7 in the right place`, share: st.hits.map(h => h ? '🟩' : '⬜').join('') }),
};

/* ---------- One Hole: a new crazy golf hole every day, checked to be playable ---------- */
const overlap = (a, b, m) => a[0] < b[0] + b[2] + m && b[0] < a[0] + a[2] + m && a[1] < b[1] + b[3] + m && b[1] < a[1] + a[3] + m, box = (x, y, r) => [x - r, y - r, 2 * r, 2 * r];
function solve(H, r) {                                                       // fewest strokes a patient player needs
  let at = [H.tee]; for (let s = 1; s <= 4; s++) { const next = []; for (const [x, y] of at) for (let i = 0; i < (s === 1 ? 420 : 110); i++) { const o = U.putt(H, x, y, r() * Math.PI * 2, .08 + r() * .92); if (o.in) return s; if (!o.wet) next.push([o.x, o.y]); } if (!next.length) return 9; next.sort((a, b) => Math.hypot(a[0] - H.cup[0], a[1] - H.cup[1]) - Math.hypot(b[0] - H.cup[0], b[1] - H.cup[1])); at = next.slice(0, 5).concat(next.slice(5).filter((_, i) => i % 40 === 0).slice(0, 6)); } return 9;
}
const NAMES = ['The Follow-Up', 'Quarterly Target', 'Soft Launch', 'The Long Lunch', 'Hidden Fees', 'Reply All', 'The Handshake', 'Casual Friday', 'Out of Office', 'The Upsell', 'Small Print', 'Win-Back Offer', 'Second Mortgage', 'The Gimme', 'Warm Lead', 'Final Invoice', 'The Mulligan', 'Off the Record', 'Net Thirty', 'The Pitch', 'Airport Bar', 'Last Orders', 'The Group Chat', 'No Refunds'];
const hole = {
  name: 'One Hole', max: 100,
  make: memo(day => {
    const r = seeded(salt('hole' + day)), R = (a, b) => Math.round(a + r() * (b - a));
    for (let t = 0; t < 400; t++) {
      const H = { name: NAMES[turn(NAMES.length, day, 1, 'names')[0]], tee: [R(12, 88), 137], cup: [R(14, 86), R(14, 34)], walls: [], sand: [], water: [], bump: [] }, keep = [box(...H.tee, 9), box(...H.cup, 9)], put = (a, w, h, m, x0 = 0, x1 = 100) => { for (let g = 0; g < 30; g++) { const q = [R(x0, x1 - w), R(26, 118 - h), w, h]; if (!keep.some(k => overlap(k, q, m))) { keep.push(q); a.push(q); return; } } };
      for (let i = 0, n = 2 + Math.floor(r() * 2), side = r() < .5; i < n; i++, side = !side) { const w = R(40, 66), y = 48 + i * Math.floor(62 / n) + R(-3, 3), q = [side ? 0 : 100 - w, y, w, 5]; if (keep.some(k => overlap(k, q, 1))) continue; H.walls.push(q); keep.push(q); }
      if (r() < .45) put(H.walls, 5, R(16, 26), 5, 12, 88); if (r() < .7) put(H.water, R(15, 24), R(12, 20), 4); if (r() < .75) put(H.sand, R(16, 24), R(10, 16), 3); for (let i = R(1, 3); i--;) { const b = [], s = R(4, 6); put(b, s * 2, s * 2, 5, 4, 96); if (b[0]) H.bump.push([b[0][0] + s, b[0][1] + s, s]); }
      const need = solve(H, r); if (need >= 2 && need <= 3) { H.par = need + 1; return { H }; }
    } return { H: U.HOLES[day % U.HOLES.length] };
  }),
  init: P => ({ x: P.H.tee[0], y: P.H.tee[1], s: 0, k: 0 }),
  act(P, st, a) { if (a.t !== 'putt' || !Number.isFinite(a.a) || !Number.isFinite(a.p)) return; const r = U.putt(P.H, st.x, st.y, a.a, Math.max(.03, Math.min(1, a.p))); st.x = r.x; st.y = r.y; st.s += r.wet ? 2 : 1; st.k++; st.path = r.path; st.wet = r.wet ? 1 : 0; if (r.in) { const d = st.s - P.H.par; st.over = 1; st.pts = st.s === 1 || d < 0 ? 100 : [85, 70, 55, 40][d] || 25; } else if (st.s >= 8) { st.over = 1; st.gaveup = 1; st.pts = 10; } return 1; },
  view: (P, st) => ({ H: P.H, x: st.x, y: st.y, s: st.s, k: st.k, path: st.path || null, wet: st.wet, done: st.over ? 1 : 0, gaveup: st.gaveup }),
  end: (P, st) => { const d = st.s - P.H.par; return { head: st.gaveup ? 'Picked up after 8' : st.s === 1 ? 'Hole in one' : `Holed in ${st.s}, ${d < -1 ? 'eagle or better' : d < 0 ? 'birdie' : d === 0 ? 'par' : d === 1 ? 'bogey' : `${d} over par`}`, share: '⚪'.repeat(Math.min(8, st.k)) + (st.gaveup ? '' : '⛳') }; },
};

/* ---------- Mystery Film: six clues, each one worth less ---------- */
const film = {
  name: 'Mystery Film', max: 100,
  make: memo(day => { const F = D().films, f = F[turn(F.length, day, 1, 'film')[0]], al = f[0].split('='), t = al[0]; return { t, al: al.map(norm), clues: [['Where and how long', `Made in ${f[5]}, ${f[7]} minutes`], ['Genre', f[2]], ['Box office', `Took ${f[6]} worldwide`], ['Year', f[1]], ['Directed by', f[3]], ['Starring', `${f[4]}. The title starts with “${t[0]}”`]] }; }),
  init: () => ({ n: 1, tries: [] }),
  act(P, st, a) {
    if (a.t !== 'film' && a.t !== 'pass') return; if (a.t === 'film') { if (typeof a.x !== 'string') return; const x = norm(a.x.slice(0, 80)); if (!x) return; if (P.al.some(k => k === x || (k.length > 5 && !/\d/.test(k) && lev(k, x) <= (k.length > 9 ? 2 : 1)))) { st.over = 1; st.won = 1; st.pts = [100, 85, 70, 55, 40, 25][st.n - 1]; return 1; } st.tries.push(a.x.trim().slice(0, 40)); } else st.tries.push('');
    if (st.n >= 6) { st.over = 1; st.pts = 0; } else st.n++; return 1;
  },
  view: (P, st) => ({ clues: P.clues.slice(0, st.over ? 6 : st.n), n: st.n, tries: st.tries, t: st.over ? P.t : null, won: st.won, worth: [100, 85, 70, 55, 40, 25][st.n - 1] }),
  end: (P, st) => ({ head: st.won ? `${P.t}, on clue ${st.n}` : `It was ${P.t}`, share: Array.from({ length: 6 }, (_, i) => i < st.n - 1 ? '⬜' : i === st.n - 1 ? (st.won ? '🎬' : '⬜') : '▫️').join('') }),
};

const LIST = { dive, word, ten, groups, order, hole, film };
/* One person's go at one challenge: { g, day, acts, st } */
const open = (g, day, acts) => { const G = LIST[g], P = G.make(day), s = { g, day, acts: [], st: G.init(P) }; for (const a of (Array.isArray(acts) ? acts : []).slice(0, 300)) { if (s.st.over) break; act(s, a); } return s; };
function act(s, a) { if (s.st.over || !a || typeof a !== 'object') return; const r = LIST[s.g].act(LIST[s.g].make(s.day), s.st, a); if (r === 1) s.acts.push(a); return r; }
const view = (s, me) => { const G = LIST[s.g], P = G.make(s.day), o = !!s.st.over; return { g: s.g, day: s.day, k: s.acts.length, over: o, pts: o ? s.st.pts : null, end: o ? G.end(P, s.st) : null, v: G.view(P, s.st, me) }; };

/* The ledger: day -> member -> challenge -> points. Browsers keep a copy and hand it back if the server has been asleep. */
const KEEP = 63, week = day => day - (day + 3) % 7;                          // day 0 was a Thursday; weeks start on Monday
const note = (L, day, m, g, pts) => { const d = L[day] = L[day] || {}, x = d[m] = d[m] || {}; if (x[g] === undefined) { x[g] = pts; return true; } return false; };
function merge(L, o, today, ok) { let n = 0; if (o && typeof o === 'object') for (const d of Object.keys(o)) { const k = +d; if (!Number.isInteger(k) || k > today || k < today - KEEP || !o[d] || typeof o[d] !== 'object') continue; for (const m of Object.keys(o[d])) if (ok(m) && o[d][m] && typeof o[d][m] === 'object') for (const g of Object.keys(LIST)) { const p = o[d][m][g]; if (Number.isInteger(p) && p >= 0 && p <= 100 && note(L, k, m, g, p)) n++; } } for (const d of Object.keys(L)) if (+d < today - KEEP) delete L[d]; return n; }
const table = (L, today) => { const t = {}, w = week(today); for (let d = w; d <= today; d++) for (const m in L[d] || {}) for (const g in L[d][m]) t[m] = (t[m] || 0) + L[d][m][g]; return t; };
const streak = (L, m, today) => { let d = L[today] && L[today][m] ? today : today - 1, n = 0; while (L[d] && L[d][m]) { n++; d--; } return n; };
root.Daily = { LIST, open, act, view, note, merge, table, streak, week, solve };
})(typeof window !== 'undefined' ? window : module.exports);
