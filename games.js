/* The Usuals: every rule lives here. The same file runs on the server (online tables)
   and in the browser (solo tables against bots). A Room holds plain JSON only. */
(function (root) {
'use strict';
let D0; const Data = () => root.Data || D0 || (D0 = Object.assign({}, require('./data.js').Data, require('./quiz.js').Data, require('./deep.js').Data, require('./today.js').Data, require('./know.js').Data));   // browsers playing online never need the banks
const { CREW, clean } = (root.Av || require('./avatar.js').Av);
const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const int = v => Number.isInteger(v) ? v : -1;
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const rankBy = s => Object.entries(s).sort((a, b) => b[1] - a[1]).map(([id, score]) => ({ id, score }));

/* ================= what to ask next =================
   Nobody should see the same question twice. Every question has a stable id, ctx.met(id) says how many
   people at the table have already had it, and ctx.mark(id) remembers it for each of them. */
const LOVES = { max: ['Sport', 'Animals'], greg: ['Music', 'Food and hobbies'], brusca: ['Books', 'Anything goes'], udi: ['Science', 'Games'], giac: ['History', 'World'], michael: ['Science', 'Music'], nico: ['Sport', 'Food and hobbies'], marcolino: ['World', 'Geography', 'Sport'] };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
const banks = {};
const line = b => l => { const [q, a, x, y, z, d, k] = l.split('\t'); return { q, a, w: [x, y, z], d: +d, k, id: hash(b + q) }; };
const bankOf = b => {                                                        // geography and history have their own games, so they are taken out of the general mix
  if (banks[b]) return banks[b]; const Q = Data().quiz, K = Data().know, own = { geo: 'oq Geography', history: 'oq History' }[b], out = new Set(['oq Geography', 'oq History']);
  if (own) return banks[b] = Q.mix.split('\n').map(line('mix')).filter(q => q.k === own && !/what year|when was|year did/i.test(q.q) || q.k === own && b === 'history').map(q => ({ ...q, q: q.q.replace(/^(Geography|History): /, '') })).concat(K[b === 'geo' ? 'geo' : 'hist'].map(([q, a, x, y, z, d, k, im]) => ({ q, a, w: [x, y, z], d: +d, k, im, id: hash(b + q + (im ? a : '')) })));
  return banks[b] = Q[b].split('\n').map(line(b)).filter(q => b !== 'mix' || !out.has(q.k));
};
const reserved = q => parseInt(q.id, 36) % 5 === 0;                          // one question in five is kept for the daily ten and never comes up at a table
function nextQuestion(st, ctx) {
  const all = bankOf(st.bank).filter(q => !reserved(q)), L = st.hit.slice(-12), rate = L.length ? L.reduce((a, b) => a + b, 0) / L.length : .55;   // recent share of right answers
  const want = rate > .72 ? 2 : rate < .34 ? 0 : 1, love = new Set(ctx.crew.flatMap(m => LOVES[m] || [])), kinds = {}, ans = new Set(st.used.map(u => norm(u.a)).concat(ctx.recent));
  st.used.forEach(u => kinds[u.k] = (kinds[u.k] || 0) + 1); let best = null, bs = -1e9;
  for (let t = 0; t < 420; t++) {
    const q = all[rnd(all.length)]; if (st.used.some(u => u.id === q.id)) continue;
    const s = -60 * ctx.met(q.id) - 5 * (kinds[q.k] || 0) - 2.2 * Math.abs(q.d - want) - (ans.has(norm(q.a)) ? 14 : 0) + (love.has(q.k.slice(3)) ? 2 : 0) + Math.random() * 3;
    if (s > bs) { bs = s; best = q; }
  }
  if (ctx.met(best.id)) for (const q of all) if (!ctx.met(q.id) && !st.used.some(u => u.id === q.id)) { best = q; break; }      // nearly used up: look properly
  return best;
}

/* ================= quizzes ================= */
function quiz(bank, name) {
  const START = 15000, SHOW = 4500, N = 10;
  const deal = (st, ctx) => { const q = nextQuestion(st, ctx); st.i++; st.ph = 'ask'; st.ans = {}; st.q = q; st.used.push({ id: q.id, k: q.k, a: q.a }); ctx.mark(q.id); ctx.recent.push(norm(q.a)); if (ctx.recent.length > 40) ctx.recent.shift(); st.opts = shuffle([q.a, ...q.w]); if (q.k === 'year') st.opts.sort(); st.dl = ctx.now + START; };
  return {
    name, min: 1, max: 8, simul: 1, late(st, id) { st.sc[id] = 0; },
    init(ctx) { const st = { bank, i: -1, used: [], hit: [], sc: {}, got: {} }; ctx.ids.forEach(id => st.sc[id] = 0); deal(st, ctx); return st; },
    act(st, id, a, ctx) {
      if (st.ph !== 'ask' || a.t !== 'pick' || st.ans[id] || !(int(a.k) >= 0 && a.k < 4)) return;
      st.ans[id] = { k: a.k, left: Math.max(0, st.dl - ctx.now) }; return true;
    },
    tick(st, ctx) {
      if (st.ph === 'ask' && (ctx.now >= st.dl || ctx.live.every(id => st.ans[id]))) {
        st.ph = 'show'; st.dl = ctx.now + SHOW; const ok = st.opts.indexOf(st.q.a);
        st.got = {}; ctx.humans.forEach(id => st.hit.push(st.ans[id] && st.ans[id].k === ok ? 1 : 0)); for (const id in st.ans) { const v = st.ans[id].k === ok ? 50 + Math.round(50 * st.ans[id].left / START) : 0; st.got[id] = v; st.sc[id] = (st.sc[id] || 0) + v; } return true;
      }
      if (st.ph === 'show' && ctx.now >= st.dl) { if (st.i >= N - 1) { st.over = 1; st.rank = rankBy(st.sc); } else deal(st, ctx); return true; }
    },
    bot(st, id, ctx) { if (st.ph !== 'ask' || (ctx && st.dl - ctx.now > START - 2600) || rnd(5)) return; const ok = st.opts.indexOf(st.q.a); return { t: 'pick', k: Math.random() < .66 - .14 * st.q.d ? ok : rnd(4) }; },
    view(st, me) {
      const show = st.ph === 'show', q = st.q;
      return { ph: st.ph, i: st.i, n: N, q: q.q, im: q.im || null, id: q.id, opts: st.opts, ok: show ? st.opts.indexOf(q.a) : -1, sc: st.sc, got: show ? st.got : {}, mine: st.ans[me] ? st.ans[me].k : -1, done: Object.keys(st.ans), picks: show ? Object.fromEntries(Object.entries(st.ans).map(([k, v]) => [k, v.k])) : {}, len: START };
    },
  };
}

/* ================= Rock Bottom: seven prompts, one long dive =================
   Eight tiers, 10 metres a point, 700 points is the sea bed. Tiers come from an answer's place in its list. */
const TIERS = [[10, 'Paddling pool'], [20, 'Smart arse'], [35, 'Regular'], [50, 'Obscure'], [65, 'Deep cut'], [80, 'Unwell'], [90, 'The Unusual'], [100, 'One in a million']];
const ODD = { ø: 'o', ł: 'l', ß: 'ss', æ: 'ae', œ: 'oe', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
const norm = s => String(s).replace(/[øłßæœđðþıØŁÆŒĐÐÞ]/g, c => ODD[c.toLowerCase()] || c).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9 ]/g, '').trim().replace(/^(the|a|an) /, '').replace(/\s+/g, ' ').trim();
function lev(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; let q = [...Array(b.length + 1).keys()], qq = q; for (let i = 1; i <= a.length; i++) { const w = [i]; let m = i; for (let j = 1; j <= b.length; j++) { w[j] = Math.min(q[j] + 1, w[j - 1] + 1, q[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) w[j] = Math.min(w[j], qq[j - 2] + 1); if (w[j] < m) m = w[j]; } if (m > 2) return 9; qq = q; q = w; } return q[b.length]; }
const lists = {};
function listOf(i) {
  if (lists[i]) return lists[i]; const [q, c, how, a] = Data().deep[i], names = a.split('|').map(x => { const e = x.indexOf('='); return e < 0 ? x : x.slice(0, e); });
  const n = names.length, e0 = n < 40 ? 4 : 5, e1 = e0 + (n < 24 ? 0 : n < 40 ? 1 : 2), e2 = e1 + Math.min(40, Math.max(5, Math.round(n * .2))), e3 = Math.min(n - 2, e2 + Math.min(250, Math.max(6, Math.round(n * .42))));
  const mid = e2 + Math.ceil((e3 - e2) / 2), e4 = e3 + Math.ceil((n - e3) / 2), want = n < 40 ? 1 : n < 120 ? 2 : 3, mil = new Set(), nice = s => /^[\p{L}][\p{L} '’.\-]{2,25}$/u.test(s);   // one to three answers in each list are one in a million: rare, real and typeable
  for (let j = 0; j < want; j++) { let k = Math.min(n - 1, e3 + Math.floor((n - e3) * (n > 400 ? [.04, .1, .18] : [.28, .54, .78])[j]) + hash(q + j).charCodeAt(0) % 5); for (let g = 0; g < 40 && (mil.has(k) || !nice(names[k])); g++) k = k + 1 < n ? k + 1 : e3; mil.add(k); }
  const tier = k => mil.has(k) ? 7 : k < e0 ? 0 : k < e1 ? 1 : k < e2 ? 2 : k < mid ? 3 : k < e3 ? 4 : k < e4 ? 5 : 6;
  const kept = Object.keys(lists); if (kept.length > 60) delete lists[kept[0]];
  return lists[i] = { q, c, how, names, tier, ends: [e0, e1, e2, mid, e3, e4, n], mil: [...mil], gem: [...mil][0], strict: how === 'w' };
}
/* Reading an answer. People leave out accents, hyphens, "the", first names, subtitles and the odd letter, write & or and, 2 or II or two,
   colour or color, one mushroom or several. All of that should land on the same entry. */
const NUM = { __proto__: null, one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9' };
const SAME = { __proto__: null, saint: 'st', sankt: 'st', mount: 'mt', mont: 'mt', monte: 'mt', doctor: 'dr', mister: 'mr', versus: 'v', vs: 'v', centre: 'center', theatre: 'theater', grey: 'gray', aluminium: 'aluminum', tyre: 'tire', n: 'and', junior: 'jr', part: '', pt: '', vol: '', volume: '', chapter: '', film: '', movie: '' }, SKIP = new Set(['the', 'and', 'of', 'a', 'an']);
const stem = w => { if (w.length > 3) { if (/ies$/.test(w)) w = w.slice(0, -3) + 'y'; else if (/(ch|sh|ss|x|z|to)es$/.test(w)) w = w.slice(0, -2); else if (/[^sui]s$/.test(w)) w = w.slice(0, -1); } if (w.length > 4) w = w.replace(/our$/, 'or').replace(/ise$/, 'ize').replace(/isation$/, 'ization').replace(/yse$/, 'yze'); return w.replace(/ae/g, 'e').replace(/oe/g, 'e'); };
const bits = t => { const w = norm(t).split(' '), o = []; w.forEach((x, i) => { x = i && NUM[x] || (i || w.length === 1 ? SAME[x] === undefined ? x : SAME[x] : SAME[x] || x); if (NUM[x] && w.length > 1 && x.length > 2) x = NUM[x]; if (x && !SKIP.has(x)) o.push(stem(x)); }); return o.length ? o : w; };
const loose = t => String(t).replace(/[-–—/]/g, ' ');
const DROP = { g: new Set('lake loch lough river mt sea ocean gulf bay strait island isle desert city town national park range mountain peak volcano reservoir lago lac'.split(' ')), c: new Set('fc afc cf sc ac as ss us uc ssc acf bc sv vfb vfl tsv ud cd rcd sd rc club football calcio 1 1909 1913 1899 1900 1907 04 05 96 09 1846 1848 de'.split(' ')) };
const readers = new Map();
function readerOf(i) {
  let R = readers.get(i); if (R) { readers.delete(i); readers.set(i, R); return R; } const [q, , how, a] = Data().deep[i], A = new Map(), B = new Map(), S = new Map(), put = (M, k, n) => { if (k && !M.has(k)) M.set(k, n); };
  const drop = DROP[how] || new Set(how === '' ? bits(q.replace(/^Name (a|an|something|the)?/, '')).filter(w => w.length > 2 && !/^(type|breed|or|other|you|can|from|any|for|that|with|made|human|people|style|brand|kind|famou|in|to)$/.test(w)) : []), cut = b => { const o = b.filter(w => !drop.has(w)); return o.length && o.length < b.length ? o.join('') : ''; };
  a.split('|').forEach((x, n) => x.split('=').forEach(y => {
    put(A, norm(y), n); if (how === 'w') return; const b = bits(y), l = loose(y), b2 = l === y ? b : bits(l); put(B, b.join(''), n); if (b2 !== b) put(B, b2.join(''), n); put(S, cut(b2), n);
    if (how === 'p') { const w = norm(l).split(' '); if (w.length > 1) { let e = w.length; if (/^(jr|sr|ii|iii|iv)$/.test(w[e - 1])) e--; for (let k = 1; k < Math.min(4, e); k++) if (k > 1 || w[e - 1].length > 2) put(S, w.slice(e - k, e).join(''), n); if (e > 2) put(S, w[0] + w[e - 1], n); if (n < 60 && w[0].length > 3) put(S, w[0], n); } }
    if (how === 't') { const c = y.split(/\s*(?::| [-–—] |\(|\)|\/|, (?=or\b))\s*/); if (c.length > 1) c.forEach((z, k) => { const m = bits(loose(z)).join(''); if (m.length > (k ? 5 : 2)) put(S, m, n); }); }
  }));
  R = { A, B, S, how, cut, keys: null }; readers.set(i, R); if (readers.size > 14) readers.delete(readers.keys().next().value); return R;
}
function near(a, b, m) {                                                     // edit distance, giving up past m
  const n = a.length, l = b.length; if (Math.abs(n - l) > m) return 9; let p2 = null, p = Array.from({ length: l + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) { const c = [i]; let lo = i; for (let j = 1; j <= l; j++) { let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c[j] = v; if (v < lo) lo = v; } if (lo > m) return 9; p2 = p; p = c; } return p[l];
}
function find(i, text) {
  const R = readerOf(i), t = norm(text); if (!t) return; let k = R.A.get(t); if (k !== undefined) return k; const { A, B, S, how, cut } = R; if (how === 'w') return;
  const b = bits(loose(text)), j = b.join(''), j0 = bits(text).join(''), raw = norm(loose(text)).split(' '), get = x => { if (!x) return; const p = B.get(x), q = S.get(x); return p !== undefined ? p : q; };
  for (const x of [j, j0, cut(b), raw.join(''), j.replace(/ue/g, 'u'), norm(loose(text)).replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u').replace(/ /g, '')]) if ((k = get(x)) !== undefined) return k;
  if (how === 'p' && raw.length > 1) for (let c = Math.min(3, raw.length - 1); c > 0; c--) { const p = A.get(raw.slice(-c).join(' ')); if (p !== undefined) return p; }                                          // the list has the surname alone
  if (how === 't' && (b.length > 1 || j.length > 6)) for (const [m, n] of B) if (m.length > j.length + 2 && m.startsWith(j) && (k === undefined || n < k)) k = n; if (k !== undefined) return k;                 // the start of a long title
  const digits = j.replace(/\D/g, ''), lim = j.length > 14 ? 3 : j.length > 8 ? 2 : j.length > 4 ? 1 : 0;
  if (lim) { let bd = 9; for (const M of [B, S]) for (const [m, n] of M) { const L = Math.min(lim, m.length > 14 ? 3 : m.length > 8 ? 2 : m.length > 4 ? 1 : 0); if (!L || Math.abs(m.length - j.length) > L || (m[0] !== j[0] && m[1] !== j[1] && m[0] !== j[1]) || (digits || /\d/.test(m)) && m.replace(/\D/g, '') !== digits) continue; const d = near(m, j, Math.min(L, bd)); if (d <= L && (d < bd || d === bd && n < k)) { bd = d; k = n; } } if (k !== undefined) return k; }
  if (Data().deep[i][1] === 'everyday life') { const w = new Set(b.filter(x => x.length > 2 && !/^(got|get|lost|my|the|was|had|have|with|for|your|you|not|didnt|dont|that|this|they|she|her|his|him|out|off|all|too|into|from|some|one|new|big|old|bad|good|make|made|take|went|thing|something|someone|want|need|just|can|cant|are|and)$/.test(x))); let best = 0; if (w.size) Data().deep[i][3].split('|').forEach((x, n) => { for (const y of x.split('=')) { const m = bits(loose(y)).filter(z => w.has(z)).length; if (m > best) { best = m; k = n; } } }); if (k !== undefined) return k; }   // no right answers here, so the gist is enough
  if (how === '' && b.length > 1) for (let c = b.length - 1; c > 0; c--) { const m = b.slice(-c).join(''), p = m.length > 2 ? B.get(m) : undefined; if (p !== undefined) return p; }                               // a red onion is still an onion
}
function dive(i, text) { const k = find(i, text); if (k === undefined) return null; const P = listOf(i), t = P.tier(k); return { name: P.names[k], tier: t, pts: TIERS[t][0], k }; }
function could(i) {                                                          // three examples from each depth, and every one in a million
  const P = listOf(i), E = [0, ...P.ends], some = t => { const o = []; for (let g = 0; g < 14 && o.length < 3; g++) { const k = E[t] + ((i * 31 + g * 7919) % Math.max(1, Math.min(E[t + 1] - E[t], 400))); if (k < E[t + 1] && !P.mil.includes(k) && !o.includes(P.names[k])) o.push(P.names[k]); } return o; };
  return [0, 1, 2, 3, 4, 5, 6].map(some).concat([P.mil.map(k => P.names[k])]);
}
const mould = q => q.replace(/^(Name a (?:song by|film with|film directed by|city or town in|player who has played for|club that has played in|film released|film whose title starts|city or town anywhere that starts|country that starts)).*$/, '$1');
const dayNo = now => Math.floor(now / 864e5);
const seeded = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const dailySets = new Map(), NOT_DAILY = new Set(['wordplay', 'everyday life']);     // the daily dive is pure general knowledge
function dailyPrompts(day) {                                                 // the same seven for everyone: seven different subjects, and nothing comes round again until every subject has been used up
  const D = Data().deep, pool = {}; let n = 0; const many = {}; D.forEach((p, i) => { const m = mould(p[0]), c = many[m] = (many[m] || 0) + 1; if (!NOT_DAILY.has(p[1]) && c <= 9) { (pool[p[1]] = pool[p[1]] || []).push(i); n++; } }); const per = Math.floor(n / 7) - 6, k = day % per; if (dailySets.has(k)) return dailySets.get(k);
  const r = seeded(40961); for (const c in pool) for (let i = pool[c].length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[c][i], pool[c][j]] = [pool[c][j], pool[c][i]]; }
  for (let d = 0; d < per; d++) { const out = Object.keys(pool).filter(c => pool[c].length).map(c => [c, pool[c].length * (.55 + r() * .9)]).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([c]) => pool[c].pop()); while (out.length < 7) { const c = Object.keys(pool).sort((a, b) => pool[b].length - pool[a].length)[0]; out.push(pool[c].pop()); } for (let i = 6; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } dailySets.set(d, out); } return dailySets.get(k);
}
function pickPrompts(ctx) {                                                  // seven different subjects
  const D = Data().deep, left = {}; const soon = new Set([0, 1, 2, 3, 4, 5, 6].flatMap(d => dailyPrompts(dayNo(ctx.now) + d))); D.forEach((p, i) => { const s = ctx.met('d' + hash(p[0])) + (soon.has(i) ? 1 : 0); (left[p[1]] = left[p[1]] || []).push([i, s]); });
  const out = [], cats = shuffle(Object.keys(left)).map(c => { const m = Math.min(...left[c].map(x => x[1])), pool = left[c].filter(x => x[1] === m); return { c, m, pool }; }).sort((a, b) => a.m - b.m || (b.pool.length + Math.random() * 30) - (a.pool.length + Math.random() * 30));
  for (const { pool } of cats) { if (out.length >= 7) break; const by = {}; pool.forEach(x => (by[mould(D[x[0]][0])] = by[mould(D[x[0]][0])] || []).push(x)); const ks = Object.keys(by), w = ks.map(k => Math.min(6, by[k].length)); let r = Math.random() * w.reduce((a, b) => a + b, 0), j = 0; while ((r -= w[j]) > 0 && j < w.length - 1) j++; out.push(pick(by[ks[j]])[0]); }
  return shuffle(out);
}
const deepGame = () => ({
  name: 'Rock Bottom', min: 1, max: 8, simul: 1,
  late(st, id) { st.sc[id] = 0; st.grid[id] = Array(st.i + (st.ph === 'show' ? 1 : 0)).fill(-1); },
  init(ctx) { const st = { ps: pickPrompts(ctx), i: 0, sc: {}, grid: {}, ans: {} }; ctx.ids.forEach(id => { st.sc[id] = 0; st.grid[id] = []; }); this.ask(st, ctx); return st; },
  ask(st, ctx) { st.ph = 'pre'; st.ans = {}; st.miss = {}; st.rdy = {}; st.dl = ctx.now + 3000; ctx.mark('d' + hash(Data().deep[st.ps[st.i]][0])); },
  act(st, id, a, ctx) {
    if (a.t === 'go' && st.ph === 'show' && !st.rdy[id]) { st.rdy[id] = 1; return true; }
    if (a.t === 'allow' && ctx.host === id && st.ph === 'show' && has(st.sc, a.id) && !st.ans[a.id] && st.miss[a.id]) { st.ans[a.id] = { x: st.miss[a.id].x, r: { name: st.miss[a.id].x, tier: 2, pts: TIERS[2][0], ok: 1 } }; st.sc[a.id] += TIERS[2][0]; const G = st.grid[a.id]; G[G.length - 1] = 2; return true; }
    if (st.ph !== 'ask' || a.t !== 'say' || st.ans[id] || typeof a.x !== 'string') return;
    const x = a.x.trim().slice(0, 50); if (!x) return; const r = dive(st.ps[st.i], x); if (r) st.ans[id] = { x, r }; else { st.miss[id] = { x, k: ((st.miss[id] || {}).k || 0) + 1 }; if (ctx.unknown) ctx.unknown(st.ps[st.i], x, id, st.miss[id]); } return true;
  },
  found(st, i, id, x, r) {                                                   // the second opinion came back
    if (st.ps[st.i] !== i || st.ph !== 'ask' || st.ans[id] || !has(st.sc, id)) return false; st.ans[id] = { x, r }; return true;
  },
  tick(st, ctx) {
    if (st.ph === 'pre' && ctx.now >= st.dl) { st.ph = 'ask'; st.dl = ctx.now + 25000; return true; }
    if (st.ph === 'ask' && (ctx.now >= st.dl || ctx.live.every(id => st.ans[id]))) {
      for (const id in st.sc) { const r = st.ans[id] && st.ans[id].r; st.sc[id] += r ? r.pts : 0; st.grid[id].push(r ? r.tier : -1); }
      st.ph = 'show'; st.t0 = ctx.now; st.dl = ctx.now + 22000; return true;
    }
    if (st.ph === 'show' && (ctx.now >= st.dl || (ctx.now > st.t0 + 4200 && ctx.humans.every(id => st.rdy[id])))) { if (st.i >= 6) { st.over = 1; st.rank = rankBy(st.sc); st.unit = 'points'; } else { st.i++; this.ask(st, ctx); } return true; }
  },
  bot(st) {
    if (st.ph !== 'ask' || rnd(7)) return; const P = listOf(st.ps[st.i]), r = Math.random(), E = [0, ...P.ends], t = r < .22 ? 0 : r < .33 ? 1 : r < .62 ? 2 : r < .8 ? 3 : r < .91 ? 4 : r < .97 ? 5 : 6, a = E[t], b = E[t + 1];
    return { t: 'say', x: P.names[b > a ? a + rnd(b - a) : rnd(P.names.length)] };
  },
  view(st, me) {
    const P = listOf(st.ps[st.i]), show = st.ph === 'show';
    return { ph: st.ph, i: st.i, n: 7, q: P.q, id: 'd' + hash(P.q), cat: P.c, size: P.names.length, mil: P.mil.length, sc: st.sc, grid: st.grid, mine: st.ans[me] ? st.ans[me].x : null, miss: st.miss[me] || null, done: Object.keys(st.ans), rdy: Object.keys(st.rdy), ans: show ? st.ans : {}, wrong: show ? Object.fromEntries(Object.entries(st.miss).filter(([k]) => !st.ans[k]).map(([k, m]) => [k, m.x])) : {}, could: show ? could(st.ps[st.i]) : null, len: st.ph === 'pre' ? 3000 : 25000 };
  },
});
const deep = deepGame();

/* ================= Most Likely To ================= */
const likely = {
  name: 'Most Likely To', min: 2, max: 8, simul: 1, late(st, id) { st.sc[id] = 0; },
  init(ctx) {
    const ps = shuffle(Data().likely).map(x => [x, ctx.met('l' + hash(x))]).sort((a, b) => a[1] - b[1]).slice(0, 8).map(x => x[0]); ps.forEach(x => ctx.mark('l' + hash(x)));
    const st = { ps, i: 0, ph: 'ask', ans: {}, sc: {}, tally: {}, dl: ctx.now + 25000 }; ctx.ids.forEach(id => st.sc[id] = 0); return st;
  },
  act(st, id, a) { if (st.ph !== 'ask' || a.t !== 'vote' || st.ans[id] || !CREW.some(c => c.id === a.m)) return; st.ans[id] = a.m; return true; },
  tick(st, ctx) {
    if (st.ph === 'ask' && (ctx.now >= st.dl || ctx.live.every(id => st.ans[id]))) {
      const n = {}; for (const id in st.ans) n[st.ans[id]] = (n[st.ans[id]] || 0) + 1;
      const top = Math.max(0, ...Object.values(n)); st.win = Object.keys(n).filter(k => n[k] === top); st.top = top;
      for (const id in st.ans) if (top > 1 && st.win.includes(st.ans[id])) st.sc[id] = (st.sc[id] || 0) + 1;
      st.win.forEach(m => { if (top > 1) st.tally[m] = (st.tally[m] || 0) + 1; }); st.ph = 'show'; st.dl = ctx.now + 7000; return true;
    }
    if (st.ph === 'show' && ctx.now >= st.dl) { if (st.i >= 7) { st.over = 1; st.rank = rankBy(st.sc); } else { st.i++; st.ph = 'ask'; st.ans = {}; st.dl = ctx.now + 25000; } return true; }
  },
  bot(st) { if (st.ph === 'ask' && !rnd(4)) { const f = [...st.ps[st.i]].reduce((s, c) => s + c.charCodeAt(0), 0); return { t: 'vote', m: Math.random() < .45 ? CREW[f % 8].id : pick(CREW).id }; } },
  view(st, me) { const show = st.ph === 'show'; return { ph: st.ph, i: st.i, n: 8, q: st.ps[st.i], id: 'l' + hash(st.ps[st.i]), sc: st.sc, tally: st.tally, mine: st.ans[me] || null, done: Object.keys(st.ans), ans: show ? st.ans : {}, win: show ? st.win : [], top: st.top, len: 25000 }; },
};

const nameOf = (ctx, id) => { const p = ctx.players.find(q => q.id === id); return p ? p.name : 'Someone'; };
const say = (st, m) => { st.log.unshift(m); st.log.length = Math.min(st.log.length, 7); };

/* ================= Usual Island: settle, trade, build. First to ten ================= */
const RES = ['timber', 'clay', 'wool', 'grain', 'stone'];
const RNAME = { timber: 'Timber', clay: 'Clay', wool: 'Wool', grain: 'Grain', stone: 'Stone' };
const COST = { road: { timber: 1, clay: 1 }, house: { timber: 1, clay: 1, wool: 1, grain: 1 }, town: { grain: 2, stone: 3 }, card: { wool: 1, grain: 1, stone: 1 } };
const STOCK = { road: 15, house: 5, town: 4 };                               // pieces each player has
const CARD = { guard: ['Guard', 'Move the bandit and take a card from someone beside it. Three guards played earn 2 points.'], point: ['Landmark', 'Worth 1 point. Stays hidden until the end.'], roads: ['Road crew', 'Build two roads for free.'], harvest: ['Good harvest', 'Take any two resources from the bank.'], corner: ['Corner the market', 'Name a resource. Everyone hands you all of theirs.'] };
const GEO = {};
function geo(R) {
  if (GEO[R]) return GEO[R]; const hx = [], V = [], E = [], vi = {}, ei = {}, eh = [];
  for (let q = -R; q <= R; q++) for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) hx.push([q, r]);
  const H = hx.map(([q, r]) => {
    const x = Math.sqrt(3) * (q + r / 2), y = 1.5 * r;
    const vs = [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 180 * (60 * i - 90), X = x + Math.cos(a), Y = y + Math.sin(a), k = Math.round(X * 50) + ',' + Math.round(Y * 50); if (!has(vi, k)) { vi[k] = V.length; V.push({ x: X, y: Y, h: [], e: [], n: [] }); } return vi[k]; });
    return { q, r, x, y, v: vs };
  });
  H.forEach((h, i) => { h.v.forEach(v => V[v].h.push(i)); h.v.forEach((a, j) => { const b = h.v[(j + 1) % 6], k = Math.min(a, b) + '-' + Math.max(a, b); if (!has(ei, k)) { ei[k] = E.length; eh.push([]); E.push([a, b]); V[a].e.push(ei[k]); V[b].e.push(ei[k]); V[a].n.push(b); V[b].n.push(a); } eh[ei[k]].push(i); }); });
  /* the coast in order round the island, and evenly spaced berths for the harbours */
  const mid = e => [(V[E[e][0]].x + V[E[e][1]].x) / 2, (V[E[e][0]].y + V[E[e][1]].y) / 2], coast = E.map((_, e) => e).filter(e => eh[e].length === 1).sort((a, b) => { const p = mid(a), q = mid(b); return Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]); }), n = R === 3 ? 11 : 9;
  const berths = Array.from({ length: n }, (_, i) => { const e = coast[Math.floor(i * coast.length / n)], m = mid(e), h = H[eh[e][0]], d = Math.hypot(m[0] - h.x, m[1] - h.y); return { e, x: m[0] + (m[0] - h.x) / d * .52, y: m[1] + (m[1] - h.y) / d * .52 }; });
  return GEO[R] = { H, V, E, berths };
}
const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
const total = h => RES.reduce((s, r) => s + h[r], 0);
const can = (h, c) => Object.keys(c).every(r => h[r] >= c[r]), pay = (h, c, k = 1) => Object.keys(c).forEach(r => h[r] -= c[r] * k);
const ISL_TURN = 120000;
const inBank = (st, r) => st.bank - st.order.reduce((s, id) => s + st.hand[id][r], 0);
const built = (st, id) => { const o = { road: 0, house: 0, town: 0 }; for (const e in st.rd) if (st.rd[e] === id) o.road++; for (const v in st.b) if (st.b[v].p === id) o[st.b[v].c ? 'town' : 'house']++; return o; };
const rates = (st, id) => { const o = Object.fromEntries(RES.map(r => [r, 4])), { E, berths } = geo(st.R); berths.forEach((b, i) => { if (!E[b.e].some(v => has(st.b, v) && st.b[v].p === id)) return; const k = st.port[i]; if (k === 'any') RES.forEach(r => o[r] = Math.min(o[r], 3)); else o[k] = 2; }); return o; };
const okHouse = (st, v, id, setup) => { const { V } = geo(st.R); return v >= 0 && v < V.length && !has(st.b, v) && V[v].n.every(o => !has(st.b, o)) && (setup || V[v].e.some(e => st.rd[e] === id)); };
const okRoad = (st, e, id) => { const { V, E } = geo(st.R); if (!(e >= 0 && e < E.length) || has(st.rd, e)) return false; if (st.ph === 'setR') return E[e].includes(st.lastV); return E[e].some(v => has(st.b, v) ? st.b[v].p === id : V[v].e.some(o => st.rd[o] === id)); };
function longest(st, id) {
  const { V, E } = geo(st.R), mine = Object.keys(st.rd).filter(e => st.rd[e] === id).map(Number); let best = 0;
  const walk = (v, used, d) => { best = Math.max(best, d); if (d && has(st.b, v) && st.b[v].p !== id) return; for (const e of V[v].e) if (st.rd[e] === id && !used.has(e)) { used.add(e); walk(E[e][0] === v ? E[e][1] : E[e][0], used, d + 1); used.delete(e); } };
  new Set(mine.flatMap(e => E[e])).forEach(v => walk(v, new Set(), 0)); return best;
}
const hidden = (st, id) => st.dev[id].filter(c => c.k === 'point').length;
function islScore(st) {                                                      // st.vp is what everyone can see; landmarks are added only at the end
  st.vp = {}; st.order.forEach(id => st.vp[id] = 0); Object.values(st.b).forEach(b => st.vp[b.p] += b.c ? 2 : 1);
  st.len = Object.fromEntries(st.order.map(id => [id, longest(st, id)])); const best = Math.max(...Object.values(st.len)), tops = st.order.filter(id => st.len[id] === best);   // the holder keeps it on a tie; if a road is cut and others tie, nobody has it
  if (best < 5) st.lr = null; else if (!tops.includes(st.lr)) st.lr = tops.length === 1 ? tops[0] : null;
  st.order.forEach(id => { if (st.bn[id] >= 3 && st.bn[id] > (st.la ? st.bn[st.la] : 2)) st.la = id; });
  if (st.lr) st.vp[st.lr] += 2; if (st.la) st.vp[st.la] += 2;
}
const islCheck = (st, ctx) => { islScore(st); const id = st.order[st.turn]; if (!st.ph.startsWith('set') && st.vp[id] + hidden(st, id) >= st.goal) { st.over = 1; const h = hidden(st, id); st.order.forEach(o => st.vp[o] += hidden(st, o)); st.why = `${nameOf(ctx, id)} reaches ${st.vp[id]} points${h ? `, ${h} of them from landmarks` : ''}.`; st.rank = rankBy(st.vp); st.first = id; st.rank.sort((a, b) => (b.id === id) - (a.id === id)); st.unit = 'points'; } };
const listed = o => Object.entries(o).map(([r, n]) => `${n} ${RNAME[r].toLowerCase()}`).join(', ');
const isl = {
  name: 'Usual Island', min: 2, max: 8,
  init(ctx) {
    const R = ctx.ids.length > 4 ? 3 : 2, { H, V, berths } = geo(R), dbl = R === 3 ? 2 : 1;
    const res = shuffle([].concat(...[['grain', 4], ['wool', 4], ['timber', 4], ['clay', 3], ['stone', 3]].map(([r, n]) => Array(n * dbl).fill(r)), 'desert'));
    const nums = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]; let hex, t = 0;
    do { const bag = shuffle(R === 3 ? [...nums, ...nums] : nums); hex = H.map((h, i) => ({ res: res[i], num: res[i] === 'desert' ? 0 : bag.pop() })); }
    while (++t < 900 && V.some(v => v.h.filter(i => PIPS[hex[i].num] === 5).length > 1));
    const kinds = [...RES, 'any', 'any', 'any', 'any', 'any', 'any'].slice(0, berths.length), deck = shuffle([].concat(...(R === 3 ? [['guard', 20], ['point', 5], ['roads', 3], ['harvest', 3], ['corner', 3]] : [['guard', 14], ['point', 5], ['roads', 2], ['harvest', 2], ['corner', 2]]).map(([k, n]) => Array(n).fill(k))));
    const st = { R, hex, port: shuffle(kinds), deck, bank: R === 3 ? 32 : 19, rob: res.indexOf('desert'), b: {}, rd: {}, hand: {}, dev: {}, bn: {}, order: shuffle(ctx.ids), ph: 'setV', turn: 0, step: 0, tn: 0, lr: null, la: null, dice: null, goal: 10, log: [], free: 0, offer: null, dl: ctx.now + ISL_TURN, vp: {}, len: {}, rounds: 0 };
    ctx.ids.forEach(id => { st.hand[id] = Object.fromEntries(RES.map(r => [r, 0])); st.dev[id] = []; st.bn[id] = 0; st.vp[id] = 0; st.len[id] = 0; });
    say(st, 'Everyone places two houses, each with a road. The second house brings in its first resources.'); return st;
  },
  cur: st => st.order[st.turn],
  drop(st, id, c, ctx) { pay(st.hand[id], c); delete st.need[id]; say(st, `${nameOf(ctx, id)} discards ${Object.values(c).reduce((a, b) => a + b, 0)} cards`); if (!Object.keys(st.need).length) { st.ph = 'rob'; st.back = 'main'; st.dl = ctx.now + ISL_TURN; } },
  spare(st, id) { const h = { ...st.hand[id] }, c = {}; for (let k = st.need[id]; k--;) { const r = RES.slice().sort((a, b) => h[b] - h[a] || Math.random() - .5)[0]; h[r]--; c[r] = (c[r] || 0) + 1; } return c; },
  steal(st, id, o, ctx) { const bag = RES.flatMap(q => Array(st.hand[o][q]).fill(q)); if (bag.length) { const r = pick(bag); st.hand[o][r]--; st.hand[id][r]++; say(st, `${nameOf(ctx, id)} takes a card from ${nameOf(ctx, o)}`); } st.vic = null; st.ph = st.back || 'main'; },
  act(st, id, a, ctx) {
    if (!a || !has(st.hand, id)) return; const { H, V } = geo(st.R), me = st.order[st.turn], h = st.hand[id], N = st.order.length, who = () => nameOf(ctx, id);
    if (st.ph === 'disc') { if (a.t !== 'disc' || !has(st.need, id) || !a.c || typeof a.c !== 'object') return; const c = {}; let k = 0; for (const r of RES) { const n = Math.max(0, int(a.c[r]) || 0); if (n) { c[r] = n; k += n; } } if (k !== st.need[id] || !can(h, c)) return; isl.drop(st, id, c, ctx); return true; }
    if (a.t === 'accept' && st.offer && id !== me && can(h, st.offer.get) && can(st.hand[me], st.offer.give)) {
      const o = st.offer; pay(h, o.get); pay(h, o.give, -1); pay(st.hand[me], o.give); pay(st.hand[me], o.get, -1); st.offer = null; say(st, `${who()} trades ${listed(o.get)} for ${listed(o.give)} with ${nameOf(ctx, me)}`); return true;
    }
    if (a.t === 'refuse' && st.offer && id !== me && !st.offer.no.includes(id)) { st.offer.no.push(id); if (st.offer.no.length >= N - 1) { st.offer = null; say(st, `No takers for ${nameOf(ctx, me)}’s offer`); } return true; }
    if (id !== me) return;
    if (st.ph === 'setV' && a.t === 'house' && okHouse(st, int(a.at), id, true)) {
      st.b[a.at] = { p: id, c: 0 }; st.lastV = a.at; st.ph = 'setR';
      if (st.step >= N) V[a.at].h.forEach(i => { const r = st.hex[i].res; if (r !== 'desert') h[r]++; }); islScore(st); return true;
    }
    if (st.ph === 'setR' && a.t === 'road' && okRoad(st, int(a.at), id)) {
      st.rd[a.at] = id; st.step++; st.dl = ctx.now + ISL_TURN; islScore(st);
      if (st.step >= 2 * N) { st.turn = 0; st.ph = 'roll'; say(st, `The island is settled. ${nameOf(ctx, st.order[0])} starts.`); } else { st.turn = st.step < N ? st.step : 2 * N - 1 - st.step; st.ph = 'setV'; } return true;
    }
    if (st.ph === 'roll' && a.t === 'roll') {
      const d = [1 + rnd(6), 1 + rnd(6)], s = d[0] + d[1]; st.dice = d; st.rolls = (st.rolls || 0) + 1; st.gain = {};
      if (s === 7) {
        say(st, `${who()} rolls 7. The bandit moves`); st.need = {}; st.order.forEach(o => { const k = total(st.hand[o]); if (k > 7) st.need[o] = Math.floor(k / 2); });
        if (Object.keys(st.need).length) { st.ph = 'disc'; st.dl = ctx.now + 45000; } else { st.ph = 'rob'; st.back = 'main'; }
      } else {
        const due = {}; st.hex.forEach((x, i) => { if (x.num === s && st.rob !== i) H[i].v.forEach(v => { if (has(st.b, v)) { const b = st.b[v], o = due[x.res] = due[x.res] || {}; o[b.p] = (o[b.p] || 0) + (b.c ? 2 : 1); } }); });
        for (const r in due) { const ps = Object.keys(due[r]), want = ps.reduce((n, p) => n + due[r][p], 0), left = inBank(st, r); if (want > left && ps.length > 1) { say(st, `The bank is out of ${r}`); continue; } ps.forEach(p => { const k = Math.min(due[r][p], left); if (!k) return; st.hand[p][r] += k; (st.gain[p] = st.gain[p] || {})[r] = k; }); }
        st.ph = 'main'; say(st, `${who()} rolls ${s}`);
      } return true;
    }
    if (st.ph === 'rob' && a.t === 'rob' && int(a.at) >= 0 && a.at < H.length && a.at !== st.rob) {
      st.rob = a.at; const vs = [...new Set(H[a.at].v.filter(v => has(st.b, v)).map(v => st.b[v].p))].filter(o => o !== id && total(st.hand[o]));
      if (vs.length > 1) { st.vic = vs; st.ph = 'steal'; } else if (vs.length) isl.steal(st, id, vs[0], ctx); else st.ph = st.back || 'main'; return true;
    }
    if (st.ph === 'steal' && a.t === 'steal' && st.vic.includes(a.p)) { isl.steal(st, id, a.p, ctx); return true; }
    if (a.t === 'play' && !st.played && (st.ph === 'main' || (st.ph === 'roll' && a.k === 'guard'))) {                                // one card a turn, never one bought this turn
      const D = st.dev[id], i = D.findIndex(c => c.k === a.k && c.t < st.tn); if (i < 0 || a.k === 'point') return;
      if (a.k === 'harvest') { if (!RES.includes(a.a) || !RES.includes(a.b) || inBank(st, a.a) < (a.a === a.b ? 2 : 1) || inBank(st, a.b) < 1) return; h[a.a]++; h[a.b]++; say(st, `${who()} plays Good harvest: ${a.a === a.b ? `2 ${a.a}` : `${a.a} and ${a.b}`}`); }
      else if (a.k === 'corner') { if (!RES.includes(a.r)) return; let n = 0; st.order.forEach(o => { if (o !== id) { n += st.hand[o][a.r]; st.hand[o][a.r] = 0; } }); h[a.r] += n; say(st, `${who()} corners the market in ${a.r} and collects ${n}`); }
      else if (a.k === 'roads') { st.free = Math.min(2, STOCK.road - built(st, id).road); say(st, `${who()} plays Road crew`); }
      else if (a.k === 'guard') { st.bn[id]++; st.back = st.ph; st.ph = 'rob'; say(st, `${who()} plays a Guard`); } else return;
      D.splice(i, 1); st.played = 1; st.offer = null; islCheck(st, ctx); return true;
    }
    if (st.ph !== 'main') return; const B = built(st, id);
    if (a.t === 'road' && okRoad(st, int(a.at), id) && B.road < STOCK.road && (st.free || can(h, COST.road))) { if (st.free) st.free--; else pay(h, COST.road); st.rd[a.at] = id; islCheck(st, ctx); return true; }
    if (a.t === 'house' && okHouse(st, int(a.at), id) && B.house < STOCK.house && can(h, COST.house)) { pay(h, COST.house); st.b[a.at] = { p: id, c: 0 }; say(st, `${who()} builds a house`); islCheck(st, ctx); return true; }
    if (a.t === 'town' && int(a.at) >= 0 && has(st.b, a.at) && st.b[a.at].p === id && !st.b[a.at].c && B.town < STOCK.town && can(h, COST.town)) { pay(h, COST.town); st.b[a.at].c = 1; say(st, `${who()} upgrades a house to a town`); islCheck(st, ctx); return true; }
    if (a.t === 'card' && st.deck.length && can(h, COST.card)) { pay(h, COST.card); st.dev[id].push({ k: st.deck.pop(), t: st.tn }); say(st, `${who()} buys a card`); islCheck(st, ctx); return true; }
    if (a.t === 'bank' && RES.includes(a.give) && RES.includes(a.get) && a.give !== a.get) { const k = rates(st, id)[a.give]; if (h[a.give] < k || inBank(st, a.get) < 1) return; h[a.give] -= k; h[a.get]++; say(st, `${who()} trades ${k} ${a.give} for 1 ${a.get} ${k === 4 ? 'with the bank' : 'at the harbour'}`); return true; }
    if (a.t === 'offer' && a.give && a.get && !st.offer) {
      const fix = o => Object.fromEntries(RES.map(r => [r, Math.min(9, Math.max(0, int(o[r])))]).filter(x => x[1])); const give = fix(a.give), get = fix(a.get);
      if (!Object.keys(give).length || !Object.keys(get).length || !can(h, give) || Object.keys(give).some(r => get[r])) return; st.offer = { give, get, no: [], k: (st.ok = (st.ok || 0) + 1), dl: ctx.now + ((ctx.players.find(p => p.id === id) || {}).bot ? 15000 : 45000) }; return true;
    }
    if (a.t === 'cancel' && st.offer) { st.offer = null; return true; }
    if (a.t === 'end') { st.offer = null; st.free = 0; st.played = 0; st.tn++; st.turn = (st.turn + 1) % N; st.ph = 'roll'; st.gain = {}; st.dl = ctx.now + ISL_TURN; st.bt = 0; if (!st.turn) st.rounds++; islCheck(st, ctx); return true; }
  },
  tick(st, ctx) {
    if (st.offer && ctx.now > st.offer.dl) { say(st, `${nameOf(ctx, st.order[st.turn])}’s offer has expired`); st.offer = null; return true; }
    if (ctx.now < st.dl) return; const id = st.order[st.turn]; let k = 0;               // out of time: finish the turn for them
    if (st.ph === 'disc') { Object.keys(st.need).forEach(o => isl.drop(st, o, isl.spare(st, o), ctx)); return true; }
    if (!st.ph.startsWith('set')) { while (st.ph !== 'main' && k++ < 8) { if (st.ph === 'disc') Object.keys(st.need).forEach(o => isl.drop(st, o, isl.spare(st, o), ctx)); else isl.act(st, id, st.ph === 'roll' ? { t: 'roll' } : isl.bot(st, id), ctx); } if (!st.over) isl.act(st, id, { t: 'end' }, ctx); } else isl.act(st, id, isl.bot(st, id), ctx);
    st.dl = ctx.now + ISL_TURN; return true;
  },
  away(st, id) {                                                             // an empty chair does what it has to and nothing else: no building, no trading
    if (id !== st.order[st.turn] && st.ph !== 'disc') return st.offer && !st.offer.no.includes(id) ? { t: 'refuse' } : undefined;
    if (st.ph === 'roll') return { t: 'roll' }; if (st.ph === 'main') return { t: 'end' }; return isl.bot(st, id);
  },
  bot(st, id) {
    const { H, V, E } = geo(st.R), me = st.order[st.turn], h = st.hand[id];
    if (st.ph === 'disc') return has(st.need, id) ? { t: 'disc', c: isl.spare(st, id) } : undefined;
    if (id !== me) { if (!st.offer || st.offer.no.includes(id)) return; const o = st.offer, v = (c, sg) => Object.keys(c).reduce((s, r) => s + c[r] * (sg > 0 ? 1.5 / (1 + h[r]) : 1.1 / (.4 + h[r])), 0); return can(h, o.get) && st.vp[me] < st.goal - 2 && v(o.give, 1) >= v(o.get, -1) ? { t: 'accept' } : { t: 'refuse' }; }
    const rt = rates(st, id), port = v => { const i = geo(st.R).berths.findIndex(b => E[b.e].includes(v)); return i < 0 ? 0 : st.port[i] === 'any' ? 1 : 1.3; };
    const own = {}; for (const v in st.b) if (st.b[v].p === id) V[v].h.forEach(i => own[st.hex[i].res] = 1);
    const val = v => V[v].h.reduce((s, i) => s + (PIPS[st.hex[i].num] || 0), 0) + [...new Set(V[v].h.map(i => st.hex[i].res))].reduce((s, r) => s + (r === 'desert' ? 0 : own[r] ? .4 : 1.6), 0) + port(v) + Math.random() * .5;
    const top = (l, f) => l.map(x => [x, f(x)]).sort((a, b) => b[1] - a[1]).map(x => x[0])[0];
    const allV = V.map((_, i) => i), allE = E.map((_, i) => i), B = built(st, id);
    if (st.ph === 'setV') return { t: 'house', at: top(allV.filter(v => okHouse(st, v, id, true)), val) };
    const reach = e => Math.max(...E[e].map(v => okHouse(st, v, id, true) ? val(v) + 4 : Math.max(0, ...V[v].n.map(o => okHouse(st, o, id, true) ? val(o) : 0))));
    if (st.ph === 'setR') return { t: 'road', at: top(allE.filter(e => okRoad(st, e, id)), reach) };
    const D = st.dev[id].filter(c => c.t < st.tn).map(c => c.k), hurt = H[st.rob].v.some(v => has(st.b, v) && st.b[v].p === id);
    if (st.ph === 'roll') return !st.played && D.includes('guard') && hurt ? { t: 'play', k: 'guard' } : { t: 'roll' };
    if (st.ph === 'rob') return { t: 'rob', at: top(H.map((_, i) => i).filter(i => i !== st.rob), i => H[i].v.reduce((s, v) => s + (has(st.b, v) ? (st.b[v].p === id ? -9 : (1 + st.vp[st.b[v].p] * .4) * (total(st.hand[st.b[v].p]) ? 1 : .5)) : 0), 0) * (PIPS[st.hex[i].num] || .1)) };
    if (st.ph === 'steal') return { t: 'steal', p: top(st.vic, o => st.vp[o] * 2 + total(st.hand[o])) };
    if (st.offer) return;
    st.bt = (st.bt || 0) + 1; if (st.bt > 16) return { t: 'end' };
    const flats = Object.keys(st.b).map(Number).filter(v => st.b[v].p === id && !st.b[v].c), spots = B.house < STOCK.house ? allV.filter(v => okHouse(st, v, id)) : [], roads = B.road < STOCK.road ? allE.filter(e => okRoad(st, e, id)) : [];
    if (st.free && roads.length) return { t: 'road', at: top(roads, reach) };
    if (flats.length && B.town < STOCK.town && can(h, COST.town)) return { t: 'town', at: top(flats, val) };
    if (spots.length && can(h, COST.house)) return { t: 'house', at: top(spots, val) };
    const chase = roads.length && B.road < STOCK.road - 1 && (!spots.length || (st.lr !== id && st.len[id] >= 3 && h.timber > 1 && h.clay > 1));
    const goal = spots.length ? COST.house : chase && B.house < STOCK.house ? COST.road : flats.length && B.town < STOCK.town ? COST.town : COST.card, miss = Object.keys(goal).flatMap(r => Array(Math.max(0, goal[r] - h[r])).fill(r));
    if (!st.played) {
      if (D.includes('roads') && roads.length > 1) return { t: 'play', k: 'roads' };
      if (D.includes('harvest') && miss.length && inBank(st, miss[0]) > 1 && inBank(st, miss[1] || miss[0]) > 1) return { t: 'play', k: 'harvest', a: miss[0], b: miss[1] || miss[0] };
      if (D.includes('corner')) { const r = top(RES, q => st.order.reduce((s, o) => s + (o === id ? 0 : st.hand[o][q]), 0)); if (st.order.reduce((s, o) => s + (o === id ? 0 : st.hand[o][r]), 0) > 3) return { t: 'play', k: 'corner', r }; }
      if (D.includes('guard') && (hurt || st.la !== id || Math.random() < .3)) return { t: 'play', k: 'guard' };
    }
    if (chase && can(h, COST.road)) return { t: 'road', at: top(roads, reach) };
    if (miss.length) { const extra = RES.find(r => h[r] - (goal[r] || 0) >= rt[r] && !miss.includes(r)); if (extra && inBank(st, miss[0]) > 0) return { t: 'bank', give: extra, get: miss[0] }; const spare = RES.find(r => h[r] - (goal[r] || 0) >= 1 && !miss.includes(r)); if (spare && st.bt === 1 && Math.random() < .6) return { t: 'offer', give: { [spare]: 1 }, get: { [miss[0]]: 1 } }; }
    if (st.deck.length && can(h, COST.card) && (total(h) > 4 || Math.random() < .5)) return { t: 'card' };
    return { t: 'end' };
  },
  view(st, me) {
    const m = st.order[st.turn] === me, { V, E } = geo(st.R), ok = { v: [], e: [], c: [] }, mine = has(st.hand, me), B = mine ? built(st, me) : null, left = B && { road: STOCK.road - B.road, house: STOCK.house - B.house, town: STOCK.town - B.town };
    if (m && mine) {
      if (st.ph === 'setV') ok.v = V.map((_, i) => i).filter(v => okHouse(st, v, me, true)); if (st.ph === 'setR') ok.e = E.map((_, i) => i).filter(e => okRoad(st, e, me));
      if (st.ph === 'main') { const h = st.hand[me]; if (left.house && can(h, COST.house)) ok.v = V.map((_, i) => i).filter(v => okHouse(st, v, me)); if (left.road && (st.free || can(h, COST.road))) ok.e = E.map((_, i) => i).filter(e => okRoad(st, e, me)); if (left.town && can(h, COST.town)) ok.c = Object.keys(st.b).map(Number).filter(v => st.b[v].p === me && !st.b[v].c); }
    }
    return { R: st.R, hex: st.hex, port: st.port, rob: st.rob, b: st.b, rd: st.rd, order: st.order, cur: st.order[st.turn], ph: st.ph, dice: st.dice, rolls: st.rolls || 0, gain: st.gain || {}, vp: mine ? { ...st.vp, [me]: st.vp[me] + (st.over ? 0 : hidden(st, me)) } : st.vp, goal: st.goal, hand: st.hand[me] || null, cards: Object.fromEntries(st.order.map(i => [i, total(st.hand[i])])), devs: Object.fromEntries(st.order.map(i => [i, st.dev[i].length])), dev: mine ? st.dev[me].map(c => ({ k: c.k, ok: c.k !== 'point' && c.t < st.tn && !st.played && m && (st.ph === 'main' || (st.ph === 'roll' && c.k === 'guard')) ? 1 : 0 })) : [], deck: st.deck.length, rate: mine ? rates(st, me) : null, left, need: st.ph === 'disc' ? st.need : {}, vic: m && st.ph === 'steal' ? st.vic : [], bank: Object.fromEntries(RES.map(r => [r, inBank(st, r)])), bn: st.bn, road: st.len, lr: st.lr, la: st.la, free: st.free, offer: st.offer, log: st.log, ok, len: st.ph === 'disc' ? 45000 : ISL_TURN };
  },
};

/* ================= Twelve Yards: penalty shoot-out ================= */
// zones 0-5: top left, top middle, top right, low left, low middle, low right
const pens = {
  name: 'Twelve Yards', min: 2, max: 8, simul: 1,
  late(st, id) { const o = st.order, gk = o[st.i % o.length]; st.sc[id] = 0; o.push(id); while (o[st.i % o.length] !== gk) o.push(o.shift()); },   // whoever is in goal stays in goal
  init(ctx) { const order = shuffle(ctx.ids), n = order.length; const st = { order, i: 0, n: n <= 3 ? n * 3 : n <= 5 ? n * 2 : n, ph: 'ask', ans: {}, sc: {}, dl: ctx.now + 12000 }; order.forEach(id => st.sc[id] = 0); return st; },
  act(st, id, a) { if (st.ph !== 'ask' || a.t !== 'zone' || has(st.ans, id) || !(int(a.k) >= 0 && a.k < 6)) return; st.ans[id] = a.k; return true; },
  tick(st, ctx) {
    const gk = st.order[st.i % st.order.length];
    if (st.ph === 'ask' && (ctx.now >= st.dl || ctx.live.every(id => has(st.ans, id)))) {
      const d = has(st.ans, gk) ? st.ans[gk] : 4; st.dive = d; st.out = {};
      st.order.forEach(id => {
        if (id === gk) return; const z = st.ans[id]; let o;
        if (z === undefined) o = 'none'; else if (z < 3 && Math.random() < .16) o = 'over'; else if (z === d) o = 'save'; else if (z % 3 === d % 3 && Math.random() < .35) o = 'save'; else o = 'goal';
        st.out[id] = o; if (o === 'goal') st.sc[id] += z < 3 ? 3 : 2; if (o === 'save') st.sc[gk] += 2;
      }); st.ph = 'show'; st.shots = st.order.filter(id => id !== gk && st.out[id] !== 'none'); st.dl = ctx.now + 2600 + 1500 * st.shots.length; return true;
    }
    if (st.ph === 'show' && ctx.now >= st.dl) { if (++st.i >= st.n) { st.over = 1; st.rank = rankBy(st.sc); st.unit = 'points'; } else { st.ph = 'ask'; st.ans = {}; st.dl = ctx.now + 12000; } return true; }
  },
  bot(st, id) { if (st.ph === 'ask' && !rnd(3)) return { t: 'zone', k: pick([0, 2, 3, 5, 3, 5, 4, 1]) }; },
  view(st, me) { const show = st.ph === 'show'; return { ph: st.ph, i: st.i, n: st.n, gk: st.order[st.i % st.order.length], sc: st.sc, mine: has(st.ans, me) ? st.ans[me] : -1, done: Object.keys(st.ans), picks: show ? st.ans : {}, out: show ? st.out : {}, dive: show ? st.dive : -1, shots: show ? st.shots : [], len: show ? 2600 + 1500 * st.shots.length : 12000 }; },
};

/* ================= Nico Open: crazy golf ================= */
// board 100 x 150. walls [x,y,w,h], sand and water [x,y,w,h], bumpers [x,y,r]
const HOLES = [
  { name: 'The Cold Call', par: 2, tee: [50, 135], cup: [50, 22], walls: [[0, 78, 34, 5], [66, 78, 34, 5]], sand: [[38, 36, 24, 12]], water: [], bump: [] },
  { name: 'The Dogleg Negotiation', par: 4, tee: [20, 135], cup: [80, 26], walls: [[40, 50, 5, 100], [62, 0, 5, 62]], sand: [[70, 60, 22, 16]], water: [[4, 18, 26, 22]], bump: [[52, 28, 5]] },
  { name: 'Pinball Quarter', par: 3, tee: [50, 138], cup: [50, 16], walls: [[18, 104, 22, 5], [60, 104, 22, 5]], sand: [], water: [[0, 28, 18, 26], [82, 28, 18, 26]], bump: [[50, 84, 6], [28, 66, 6], [72, 66, 6], [38, 42, 5], [62, 42, 5]] },
  { name: 'Island Commission', par: 4, tee: [16, 136], cup: [50, 50], walls: [[30, 72, 40, 5]], sand: [[78, 92, 18, 30]], water: [[24, 28, 10, 40], [66, 28, 10, 40], [34, 24, 32, 9]], bump: [[50, 104, 7]] },
  { name: 'The Closer', par: 5, tee: [12, 138], cup: [88, 14], walls: [[0, 112, 72, 5], [28, 82, 72, 5], [0, 52, 72, 5], [50, 24, 5, 28]], sand: [[74, 60, 20, 14]], water: [[4, 62, 18, 14]], bump: [[84, 104, 4], [16, 98, 4]] },
];
function putt(hole, x, y, ang, pow) {
  const S = 2.2; let vx = Math.cos(ang) * pow * 3.1, vy = Math.sin(ang) * pow * 3.1; const path = [[x, y]], sx = x, sy = y, inR = (r) => x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3];
  for (let i = 0; i < 900; i++) {
    const steps = 3; for (let k = 0; k < steps; k++) {
      x += vx / steps; y += vy / steps;
      if (x < S) { x = S; vx = Math.abs(vx) * .82; } if (x > 100 - S) { x = 100 - S; vx = -Math.abs(vx) * .82; } if (y < S) { y = S; vy = Math.abs(vy) * .82; } if (y > 150 - S) { y = 150 - S; vy = -Math.abs(vy) * .82; }
      for (const w of hole.walls) { const cx = Math.max(w[0], Math.min(x, w[0] + w[2])), cy = Math.max(w[1], Math.min(y, w[1] + w[3])), dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy); if (d < S && d > 0) { const nx = dx / d, ny = dy / d, dot = vx * nx + vy * ny; x = cx + nx * S; y = cy + ny * S; if (dot < 0) { vx -= 1.82 * dot * nx; vy -= 1.82 * dot * ny; } } }
      for (const b of hole.bump) { const dx = x - b[0], dy = y - b[1], d = Math.hypot(dx, dy); if (d < S + b[2] && d > 0) { const nx = dx / d, ny = dy / d, dot = vx * nx + vy * ny; x = b[0] + nx * (S + b[2]); y = b[1] + ny * (S + b[2]); if (dot < 0) { vx -= 2.15 * dot * nx; vy -= 2.15 * dot * ny; } } }
      const v = Math.hypot(vx, vy), hx = hole.cup[0] - x, hy = hole.cup[1] - y, hd = Math.hypot(hx, hy); if (hd < 3.6 && v >= 1.45) { vx += hx / 3.6 * .09; vy += hy / 3.6 * .09; }   // too quick: it catches the lip and swings past
      if (hd < 3.6 && v < 1.45) { path.push([hole.cup[0], hole.cup[1]]); return { path, x: hole.cup[0], y: hole.cup[1], in: 1 }; }
    }
    if (hole.water.some(inR)) { path.push([x, y]); return { path, x: sx, y: sy, wet: 1 }; }
    const sp = Math.hypot(vx, vy), sand = hole.sand.some(inR), left = Math.max(0, sp * (sand ? .9 : .9835) - (sand ? .03 : .01)); path.push([+x.toFixed(2), +y.toFixed(2)]); if (left < .006) break; vx *= left / sp; vy *= left / sp;   // drag plus a constant rolling resistance, so it dies like a real putt
  }
  return { path, x: +x.toFixed(1), y: +y.toFixed(1) };
}
const golf = {
  name: 'The Nico Open', min: 1, max: 8, simul: 1,
  late(st, id) { const C = Object.values(st.card), n = st.i + (st.ph === 'show' ? 1 : 0); st.card[id] = Array.from({ length: n }, (_, h) => Math.ceil(C.reduce((a, c) => a + (c[h] || 0), 0) / Math.max(1, C.length))); if (st.ph === 'play') st.b[id] = { x: HOLES[st.i].tee[0], y: HOLES[st.i].tee[1], s: 0, done: 0, k: 0, busy: 0, path: null }; },   // the holes they missed cost the table's average
  init(ctx) { const st = { i: 0, card: {}, dl: 0 }; ctx.ids.forEach(id => st.card[id] = []); golf.tee(st, ctx); return st; },
  tee(st, ctx) { st.ph = 'play'; st.b = {}; for (const id in st.card) st.b[id] = { x: HOLES[st.i].tee[0], y: HOLES[st.i].tee[1], s: 0, done: 0, k: 0, busy: 0, path: null }; st.dl = ctx.now + 90000; },
  act(st, id, a, ctx) {
    const b = st.b[id]; if (!b || b.done || st.ph !== 'play' || a.t !== 'putt' || ctx.now < b.busy || !Number.isFinite(a.a) || !Number.isFinite(a.p)) return;
    const r = putt(HOLES[st.i], b.x, b.y, a.a, Math.max(.03, Math.min(1, a.p))); b.x = r.x; b.y = r.y; b.s += r.wet ? 2 : 1; b.k++; b.path = r.path; b.wet = r.wet ? 1 : 0; b.busy = ctx.now + Math.min(4200, r.path.length * 16) + 150;
    if (r.in) b.done = 1; else if (b.s >= 7) { b.done = 1; b.s = 8; b.gaveup = 1; } return true;
  },
  tick(st, ctx) {
    if (st.ph === 'play' && (ctx.now >= st.dl || ctx.live.every(id => !st.b[id] || (st.b[id].done && ctx.now > st.b[id].busy)))) {
      for (const id in st.b) { if (!st.b[id].done) st.b[id].s = 8; st.card[id].push(st.b[id].s); } st.ph = 'show'; st.dl = ctx.now + 6500; return true;
    }
    if (st.ph === 'show' && ctx.now >= st.dl) { if (st.i >= HOLES.length - 1) { const s = {}; for (const id in st.card) s[id] = st.card[id].reduce((x, y) => x + y, 0); st.over = 1; st.rank = rankBy(s).reverse(); st.unit = 'strokes'; st.low = 1; } else { st.i++; golf.tee(st, ctx); } return true; }
  },
  bot(st, id, ctx) {
    const b = st.b[id]; if (st.ph !== 'play' || !b || b.done || ctx.now < b.busy + 500 || rnd(3)) return; const H = HOLES[st.i]; let best = null;
    for (let i = 0; i < 70; i++) { const a = Math.random() * Math.PI * 2, p = .1 + Math.random() * .9, r = putt(H, b.x, b.y, a, p), blocked = H.walls.reduce((s, w) => { const y = w[1] + w[3] / 2; return s + (w[2] > w[3] && (r.y - y) * (H.cup[1] - y) < 0 ? 22 : 0); }, 0), d = r.in ? -40 : Math.hypot(r.x - H.cup[0], r.y - H.cup[1]) + blocked + (r.wet ? 60 : 0); if (!best || d < best.d) best = { d, a, p }; }
    return { t: 'putt', a: best.a + (Math.random() - .5) * .07, p: Math.min(1, best.p * (1 + (Math.random() - .5) * .08)) };
  },
  view(st, me, ctx) { return { ph: st.ph, i: st.i, n: HOLES.length, b: Object.fromEntries(Object.entries(st.b).map(([k, b]) => [k, { x: b.x, y: b.y, s: b.s, done: b.done, k: b.k, wet: b.wet, gaveup: b.gaveup, path: ctx.now < b.busy ? b.path : null }])), card: st.card, len: 90000 }; },
};

const GAMES = { isl, deep, football: quiz('football', 'Extra Time'), movies: quiz('movies', 'Director’s Cut'), rap: quiz('rap', '16 Bars'), mix: quiz('mix', 'The Usual Mix'), likely, pens, golf };

/* ================= what to play next ================= */
const LIKES = { max: ['football', 'beef', 'pens', 'poker', 'pins'], greg: ['rap', 'poker', 'likely', 'pins'], brusca: ['movies', 'timeline', 'deep', 'history'], udi: ['brains', 'isl', 'hilo', 'ballpark'], giac: ['history', 'geo', 'beef', 'football'], michael: ['brains', 'deep', 'mix', 'isl'], nico: ['pins', 'golf', 'beef', 'geo', 'poker'], marcolino: ['poker', 'beef', 'ballpark', 'isl', 'hilo'] };
const LONG = new Set(['beef', 'isl', 'poker']);
function recommend(room) {
  const hum = room.players.filter(p => !p.bot), n = hum.length, H = room.hist, last = H[H.length - 1];
  return Object.keys(GAMES).map(k => {
    const fans = hum.filter(p => (LIKES[p.member] || []).includes(k)).map(p => p.name), ago = H.length - 1 - H.lastIndexOf(k), played = H.includes(k);
    let s = 3 * fans.length / Math.max(1, n) + (LIKES[(hum[0] || {}).member] || []).includes(k) * .4, why = fans.length ? `Made for ${fans.slice(0, 2).join(' and ')}` : 'A bit of variety';
    if (played) s -= Math.max(0, 5 - ago); else { s += 1.2; if (H.length) why += ', not played yet tonight'; }
    if (LONG.has(last) && !LONG.has(k)) { s += 1.6; why = 'A quick one after all that plotting'; } if (LONG.has(k)) s += n >= 3 && n <= 5 ? 1.2 : n >= 6 || LONG.has(last) ? -2 : 0; if (H.length >= 3 && LONG.has(k) && !H.slice(-3).some(x => LONG.has(x))) { s += 1; why = 'You’ve warmed up. Time for a proper board'; }
    if (k === 'likely') s += n >= 4 ? 1.5 : n < 3 ? -2 : 0; if (k === 'likely' && n >= 5) why = 'Best with a crowd, and you have one'; if (k === 'pens' && n >= 2) s += .5;
    return { k, s: s + (parseInt(hash(room.code + H.length + k), 36) % 100) / 160, why };
  }).sort((a, b) => b.s - a.s).slice(0, 3).map(({ k, why }) => ({ k, why }));
}

/* ================= a table ================= */
const GRACE = 10000, seated = (p, now) => p.bot || p.on || (!p.left && now - (p.offAt || 0) < GRACE);   // a reload shouldn't cost anyone their turn
const U_FIGHT = n => n < 2 ? 0 : Math.max(120, Math.min(520, 2300 / (n - 1)));   // ms between the rolls of one battle, so nobody attacks again before the last one has been seen
const THROW = ['tomato', 'beer', 'kiss', 'trout'], EMOTE = { clap: 1, hat: 1, crown: 1, fire: 1, cheers: 1, fish: 0, clown: 0, violin: 0, tears: 0, chicken: 0, snooze: 0, atm: 0, laugh: 0, snail: 0 };   // 1 is a compliment, 0 is not
class Room {
  constructor(code, o) { Object.assign(this, { code, players: [], host: null, game: null, recent: [], hist: [], fx: [], chat: [], votes: {}, rev: 0, touched: Date.now(), result: null }, o || {}); this.nextBot = {}; this.memory = this.memory || {}; }
  p(id) { return this.players.find(p => p.id === id); }
  // memory: person -> Set of question ids, shared between tables (the server and the browser both persist it)
  memOf(p) { const k = p.member === 'guest' ? p.id : p.member; return this.memory[k] || (this.memory[k] = new Set()); }
  ctx(now) {
    const inG = this.game ? this.game.ids : this.players.map(p => p.id), at = inG.map(id => this.p(id)).filter(Boolean), hum = at.filter(p => !p.bot && p.on);
    return { now, unknown: this.onUnknown ? (i, x, id, m) => this.onUnknown(this, i, x, id, m) : null, host: this.host, ids: inG, players: this.players, live: at.filter(p => seated(p, now)).map(p => p.id), humans: hum.map(p => p.id), crew: hum.map(p => p.member), recent: this.recent, met: id => hum.reduce((n, p) => n + this.memOf(p).has(id), 0), mark: id => hum.forEach(p => { const m = this.memOf(p); m.delete(id); m.add(id); if (m.size > 9000) m.delete(m.values().next().value); }) };
  }
  /* Seats. A seat belongs to a person, not to a phone: leaving, losing signal or changing device never loses what was in front of you.
     Someone new who arrives mid-game takes over a bot, with whatever that bot had; in games where everybody plays at once they simply sit down. */
  rekey(a, b) { for (const k of ['players', 'game', 'votes', 'host', 'owner', 'fx', 'chat', 'result', 'felt', 'later']) if (this[k]) this[k] = JSON.parse(JSON.stringify(this[k]).split(JSON.stringify(a)).join(JSON.stringify(b))); const m = this.game && this.game.key === 'deep' && this.game.st.miss; for (const k in m) m[k].w = 0; }
  seatFor(prof) { return this.p(prof.id) || (this.players.find(q => !q.bot && !q.on && q.member === prof.member && (prof.member !== 'guest' || (q.name === prof.name && q.name !== 'Guest')))); }
  standing(id) {                                                             // what is waiting for them, in words
    const g = this.game, st = g && g.st, n = (k, w) => `${k.toLocaleString('en')} ${w}${k === 1 ? '' : 's'}`; if (!g || !g.ids.includes(id)) return '';
    if (g.key === 'poker') return n((st.chips[id] || 0) + (st.ph === 'show' ? 0 : st.put[id] || 0), 'chip'); if (g.key === 'beef') return n(Object.values(st.own).filter(o => o === id).length, 'land'); if (g.key === 'isl') return n(st.vp[id] || 0, 'point'); if (g.key === 'golf') return n(st.card[id].reduce((x, y) => x + y, 0), 'stroke'); if (g.key === 'deep') return n((st.sc[id] || 0) * 10, 'metre'); return n(st.sc[id] || 0, 'point');
  }
  alive(id) { const g = this.game, st = g.st; return g.key === 'poker' ? st.chips[id] + (st.put[id] || 0) > 0 && !st.out.includes(id) : g.key === 'beef' ? Object.values(st.own).includes(id) : true; }
  tell(x) { this.news = { k: ((this.news || {}).k || 0) + 1, x }; }
  join(prof) {
    let p = this.p(prof.id); const now = Date.now(), g = this.game;
    if (!p && (p = this.seatFor(prof))) { this.rekey(p.id, prof.id); p = this.p(prof.id); }        // same person, new phone
    if (p) { const was = !p.on, had = this.standing(p.id); if (was && (p.left || now - (p.offAt || 0) > 15000)) this.tell(`${p.name} is back${had ? ` with ${had}` : ''}`); if (g) { prof = { ...prof, name: p.name, member: p.member }; } }
    else {
      const bots = this.players.filter(q => q.bot), pickBot = L => L.find(q => q.member === prof.member) || L.find(q => q.auto) || L[0], twin = this.players.filter(q => !q.bot && q.name.replace(/ \d$/, '') === prof.name).length; if (twin) prof = { ...prof, name: `${prof.name} ${twin + 1}` };
      const b = g ? pickBot(bots.filter(q => g.ids.includes(q.id) && this.alive(q.id))) : bots.find(q => q.auto || q.member === prof.member) || (this.players.length >= 8 && bots[0]);
      if (b) { const from = b.name, id = b.id; this.rekey(id, prof.id); p = this.p(prof.id); p.bot = false; delete p.auto; const had = this.standing(p.id); this.tell(g ? `${prof.name} is in and takes over ${from === prof.name ? 'from the bot' : `${from}’s seat`}${had ? `: ${had}` : ''}` : `${prof.name} sat down`); }
      else {
        if (this.players.length >= 8) return 'That table is full'; p = { id: prof.id, bot: false }; this.players.push(p);
        if (g && GAMES[g.key].late) { g.ids.push(p.id); GAMES[g.key].late(g.st, p.id, this.ctx(now)); this.tell(`${prof.name} is in${g.key === 'poker' ? ' with a fresh 1,500 chips' : ''}`); } else this.tell(g ? `${prof.name} is watching until the next game` : `${prof.name} sat down`);
      }
    }
    Object.assign(p, { name: prof.name, member: prof.member, look: prof.look, on: true, left: false }); const h = this.host && this.p(this.host); if (!this.owner) this.owner = p.id; if (!h || h.bot || !h.on || this.owner === p.id) this.host = p.id; this.bump();
  }
  bump() { this.rev++; this.touched = Date.now(); }
  leave(id, gone) {
    const p = this.p(id), g = this.game; if (!p) return; const held = g && g.ids.includes(id), had = this.standing(id);
    if (gone && !held) this.players = this.players.filter(q => q !== p); else { p.on = false; p.offAt = Date.now(); if (gone) p.left = true; } delete this.votes[id];
    if (gone) { this.tell(`${p.name} left${held ? `. ${had ? had[0].toUpperCase() + had.slice(1) : 'The seat'} kept for them` : ''}`); if (this.host === id) this.handOver(); } this.bump();
  }
  handOver() { const n = this.players.find(q => !q.bot && q.on); if (n && n.id !== this.host) { this.host = n.id; this.bump(); } }
  addBot(m, auto) { if (this.players.length >= 8) return; const used = new Set(this.players.map(p => p.member)); const c = CREW.find(q => q.id === m && !used.has(m)) || pick(CREW.filter(q => !used.has(q.id))); if (!c) return; const id = 'bot-' + c.id + rnd(1e6), g = this.game; this.players.push({ id, name: c.name, member: c.id, look: (this.looks || {})[c.id] || c.look, bot: true, on: true, ...(auto ? { auto: 1 } : {}) }); if (g && GAMES[g.key].late) { g.ids.push(id); GAMES[g.key].late(g.st, id, this.ctx(Date.now())); } this.bump(); }
  act(id, m, now) {
    const me = this.p(id); if (!me || !m || typeof m !== 'object') return; const host = id === this.host;
    if (m.t === 'throw') { if (this.p(m.to) && (THROW.includes(m.what) || has(EMOTE, m.what)) && !(me.lastFx > now - 700)) { me.lastFx = now; this.addFx(id, m.to, m.what); { const F = this.felt = this.felt || {}, a = F[id] = F[id] || [0, 0, 0, 0], b = F[m.to] = F[m.to] || [0, 0, 0, 0]; if (id !== m.to) { a[m.what === 'kiss' ? 2 : EMOTE[m.what] ? 0 : 1]++; if (!EMOTE[m.what] && m.what !== 'kiss') b[3]++; } } const t = this.p(m.to); if (t.bot && Math.random() < .6) this.later = { at: now + 2300 + rnd(900), from: t.id, to: id, what: pick(EMOTE[m.what] ? ['hat', 'cheers', 'clap'] : ['laugh', 'chicken', 'violin', 'clown', 'tomato']) }; } return; }
    if (m.t === 'chat') { const x = typeof m.x === 'string' ? m.x.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 200) : ''; if (x && !(me.lastChat > now - 500)) { me.lastChat = now; this.chat.push({ k: this.chk = (this.chk || 0) + 1, id, n: me.name, m: me.member, x }); this.chat = this.chat.slice(-40); this.bump(); } return; }
    if (host && m.t === 'bot') return this.addBot(m.m);
    if (host && m.t === 'kick' && !this.game) { const b = this.p(m.id); if (b && b.bot) { this.players = this.players.filter(q => q !== b); this.bump(); } return; }
    if (m.t === 'vote') { if (m.g === null) delete this.votes[id]; else if (has(GAMES, m.g) && !(me.lastVote > now - 250)) { me.lastVote = now; this.votes[id] = m.g; if (!this.voteAt) this.voteAt = now + (this.game ? 40000 : 25000); } this.bump(); return this.count(now); }
    if (host && m.t === 'start' && has(GAMES, m.g)) return this.begin(m.g, now);
    if (host && m.t === 'stop' && this.game) { this.game = null; this.votes = {}; this.voteAt = 0; this.sweep(); this.players = this.players.filter(p => !p.auto); this.bump(); return; }
    if (m.t === 'g' && this.game && this.game.ids.includes(id) && m.a && typeof m.a === 'object') { if (GAMES[this.game.key].act(this.game.st, id, m.a, this.ctx(now))) { this.bump(); this.finish(); } }
  }
  /* Choosing a game. One person alone just starts it. With friends at the table everyone votes; more than half settles it at once,
     otherwise the most votes win when the clock runs out, with the host's vote breaking a tie. The host can also start anything outright.
     Mid-game a change needs more than half of the people playing. */
  voters() { return this.players.filter(p => !p.bot && p.on); }
  tallyOf() { const t = {}, on = new Set(this.voters().map(p => p.id)); for (const k in this.votes) if (on.has(k)) (t[this.votes[k]] = t[this.votes[k]] || []).push(k); return Object.entries(t).sort((a, b) => b[1].length - a[1].length || b[1].includes(this.host) - a[1].includes(this.host)); }
  count(now) {
    const V = this.voters(), t = this.tallyOf(); if (!t.length) { if (this.voteAt) { this.voteAt = 0; this.votes = {}; this.bump(); } return; } const [g, who] = t[0], cast = t.reduce((n, x) => n + x[1].length, 0);
    if (who.length * 2 > V.length || (!this.game && cast === V.length)) return this.begin(g, now);
    if (this.voteAt && now >= this.voteAt) { if (!this.game) return this.begin(g, now); this.votes = {}; this.voteAt = 0; this.bump(); }
  }
  begin(g, now) { const G = GAMES[g]; this.game = null; this.votes = {}; this.voteAt = 0; this.sweep(); this.players = this.players.filter(p => !p.auto); while (this.players.length < G.min) this.addBot(null, 1); this.result = null; this.game = { key: g, ids: this.players.map(p => p.id), st: null }; this.hist.push(g); if (this.hist.length > 60) this.hist.shift(); this.game.st = G.init(this.ctx(now)); this.nextBot = {}; this.bump(); }
  addFx(from, to, what) { this.fx.push({ from, to, what, k: this.fxk = (this.fxk || 0) + 1 }); this.fx = this.fx.slice(-6); this.bump(); }
  sweep() { this.players = this.players.filter(p => p.bot || !p.left); }
  finish() { const g = this.game; if (!g || !g.st.over) return; const st = g.st; this.result = { key: g.key, rank: st.rank.filter(r => this.p(r.id)).map(r => { const p = this.p(r.id); return { ...r, name: p.name, look: p.look, member: p.member, bot: p.bot }; }), unit: st.unit || 'points', why: st.why || '', low: st.low || 0, first: st.first || null, n: (this.result ? this.result.n : 0) + 1, tally: st.tally || null, grid: st.grid || null }; if (this.onWin) { const t = st.rank[0]; this.result.rank.filter(r => (st.first ? r.id === st.first : r.score === t.score) && !r.bot).forEach(r => this.onWin(r)); } if (this.onMatch) this.onMatch(this, this.result, this.felt || {}); this.felt = {}; this.game = null; this.sweep(); this.bump(); }
  tick(now) {
    if (this.voteAt) this.count(now); const h = this.p(this.host); if (h && !h.on && now - (h.offAt || 0) > GRACE) this.handOver(); if (!this.game && this.players.some(p => !p.bot && !p.on && now - (p.offAt || 0) > 120000)) { this.players = this.players.filter(p => p.bot || p.on || now - (p.offAt || 0) <= 120000); this.bump(); }
    if (this.later && now >= this.later.at) { const l = this.later; this.later = null; if (this.p(l.from) && this.p(l.to)) this.addFx(l.from, l.to, l.what); }
    const g = this.game; if (g && g.key === 'poker' && g.st.ph === 'show' && this.pkNo !== g.st.no) { this.pkNo = g.st.no; const r = (g.st.res || [])[0], w = r && this.p(r.id), b = pick(this.players.filter(p => p.bot && p !== w && g.ids.includes(p.id) && !g.st.fold[p.id])) , f = Math.random(); if (w && b && r.name && f < .4) this.later = w.bot && f < .2 ? { at: now + 900, from: w.id, to: b.id, what: pick(['atm', 'violin', 'laugh', 'fish']) } : { at: now + 900, from: b.id, to: w.id, what: pick(['clap', 'hat', 'cheers']) }; }
    if (!g || !this.players.some(p => !p.bot && p.on)) { if (g && g.st.dl) g.st.dl += now - (this.last || now); this.last = now; return; } this.last = now;
    const G = GAMES[g.key], ctx = this.ctx(now); if (G.tick(g.st, ctx)) this.bump(); if (g.st.over) return this.finish();
    for (const id of g.ids) { const p = this.p(id); if (!p) continue; if (!p.bot && (G.simul || seated(p, now))) continue; if (now < (this.nextBot[id] || 0)) continue; this.nextBot[id] = now + (G.simul ? 700 : 850 + rnd(350)); const quick = G.simul && g.st.ans && ctx.humans.length && ctx.humans.every(h => g.st.ans[h] !== undefined); let a; if (!p.bot) a = (G.away || G.bot)(g.st, id, ctx); else for (let i = quick ? 9 : 1; i-- && !a;) a = G.bot(g.st, id, ctx); if (quick) this.nextBot[id] = now + 250 + rnd(700); if (a && G.act(g.st, id, a, ctx)) { if (g.key === 'golf') this.nextBot[id] += rnd(900); if (g.key === 'beef' && a.t === 'attack') this.nextBot[id] += 900 + this.fightMs(g.st.last); this.bump(); if (g.st.over) return this.finish(); if (!G.simul) break; } }
  }
  fightMs(L) { return L && L.seq ? U_FIGHT(L.seq.length) * (L.seq.length - 1) : 0; }
  view(id, now) {
    const g = this.game; return { code: this.code, host: this.host, news: this.news || null, players: this.players.map(({ id, name, member, look, bot, on, left }) => ({ id, name, member, look, bot, on, left: !!left })), fx: this.fx, chat: this.chat, result: this.result, votes: this.voteAt ? this.votes : null, voteLeft: this.voteAt ? Math.max(0, this.voteAt - now) : 0, rec: recommend(this), game: g ? { key: g.key, ids: g.ids, left: Math.max(0, g.st.dl - now), v: GAMES[g.key].view(g.st, id, this.ctx(now)) } : null };
  }
  toJSON() { const { code, players, host, owner, game, recent, hist, rev, result } = this; return { code, players, host, owner, game, recent, hist, rev, result }; }
  wake(now) { const st = this.game && this.game.st; for (const p of this.players) if (!p.bot && p.on) { p.on = false; p.offAt = now; } if (st) { const lag = now + 15000 - (st.dl || 0); if (lag > 0) st.dl = now + 15000; if (st.offer) st.offer.dl = now + 15000; } this.last = now; return this; }   // a table that comes back after the server slept: nobody is timed out
}
const profile = (o) => { o = o || {}; const m = CREW.find(c => c.id === o.member); return { id: String(o.id || '').replace(/[^\w-]/g, '').slice(0, 40), member: m ? m.id : 'guest', name: m ? m.name : (String(o.name || 'Guest').replace(/[<>&"]/g, '').trim().slice(0, 14) || 'Guest'), look: clean(o.look || (m && m.look)) }; };

root.Usuals = { GAMES, Room, profile, geo, RES, RNAME, COST, CARD, STOCK, PIPS, HOLES, putt, dive, has, TIERS, dayNo, dailyPrompts, listOf, recommend, could, seeded, hash, norm, lev, near, find, bankOf, reserved, Data, quiz };
})(typeof window !== 'undefined' ? window : module.exports);
