/* The Usuals, the social side: match history, leaderboards, awards and nicknames.
   Everything is worked out from a plain list of finished games, so the server and every browser reach the same answer and can hand each other whatever is missing. */
(function (root) {
'use strict';
const U = root.Usuals || require('./games.js').Usuals, CREW = (root.Av || require('./avatar.js').Av).CREW, isCrew = m => CREW.some(c => c.id === m), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), MAX = 1500;
/* game: [title for whoever is best at it, why it is an honour] */
const TITLES = {
  beef: ['Small Man, Big Army', 'Best at World Beef. Compensating for something, but winning.'], poker: ['Degenerate in Chief', 'Best in the Card Room. Would bet your kidney.'], isl: ['Sheep Shagger', 'Best on Usual Island. Nobody needs that much wool.'],
  pins: ['Found the Spot First Try', 'Best at Pin Drop. First time for everything.'], geo: ['Been Around', 'Best at Atlas. Knows every border and crossed most of them.'], history: ['Fucks With the Past', 'Best at Past Lives. Should probably text fewer exes.'],
  timeline: ['Perfect Timing, For Once', 'Best at Timeline. Never came in the wrong order.'], hilo: ['Up and Down All Night', 'Best at Higher or Lower.'], ballpark: ['Close Enough, Finished Anyway', 'Best at Ballpark. Accuracy is a feeling.'],
  brains: ['Big Throbbing Brain', 'Best in the Think Tank. It has a vein.'], deep: ['Goes the Deepest', 'Best at Rock Bottom. Holds his breath, too.'], mix: ['Jack of All Trades, Master of Himself', 'Best at The Usual Mix. Mostly the second part.'],
  football: ['Only Scores Indoors', 'Best at Extra Time. Has never done it on grass.'], movies: ['Cinema Wanker', 'Best at Director’s Cut. Back row, alone.'], rap: ['Raps Naked in the Mirror', 'Best at 16 Bars. The neighbours have seen the whole set.'],
  likely: ['Knows What You Did', 'Best at Most Likely To. And who with.'], golf: ['Smoothest Stroke', 'Best at The Nico Open. It’s all in the wrist.'], pens: ['Excellent Ball Handling', 'Best at Twelve Yards. Firm but gentle.'],
};
const NICK = { max: 'Sweaty Balls', greg: 'Last Man Standing', brusca: 'Premature Cut', udi: 'Loose Connection', giac: 'The Filibuster', michael: 'Doctor Fingers', nico: 'The Nineteenth Hole', marcolino: 'Big Swinging Gilet' };
const IDEAS = ['Whiskey Dick', 'Captain Quickie', 'Minute Man', 'The Human Hangover', 'Wet Lettuce', 'Sir Cums-a-Lot', 'Half Chub', 'Lord of the Flings', 'Discount Casanova', 'The Walk of Shame', 'Two Pump Trump Card', 'Limp Biscuit', 'Hard Launch', 'Soft Landing', 'Pants Optional', 'Mister Lover Lover', 'The Morning After', 'Cheeky Bastard', 'Absolute Weapon', 'Shits & Giggles', 'Tits McGee', 'Beer Goggles', 'Regret on Legs', 'The Dry Hump', 'Commando', 'Sloppy Seconds', 'Big Dick Energy Saver', 'Kebab Romeo', 'Backdoor Bandit', 'Finishes Early', 'One Night Stan', 'Moist', 'The Wet Patch', 'Hands Off Cocktail', 'Arse Over Tit', 'Blue Balls', 'Gentleman Wanker', 'Unzipped', 'Bed Shitter'];
const cleanNick = x => typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) : '';
const fresh = () => ({ h: [], n: {}, k: new Set() });
/* a finished game: k id, t when, g game, tot chairs, hum real people, low if low scores win, u unit, r: [who, place, score, real people beaten], x: reactions [nice, nasty, kisses, received] */
function valid(r) {
  if (!r || typeof r !== 'object' || typeof r.k !== 'string' || !/^[\w-]{4,40}$/.test(r.k) || !Number.isFinite(r.t) || r.t < 1.7e12 || r.t > Date.now() + 864e5 || !has(TITLES, r.g) || !Array.isArray(r.r) || !r.r.length || r.r.length > 8) return null;
  const seen = new Set(), R = []; for (const q of r.r) { if (!Array.isArray(q) || !isCrew(q[0]) || seen.has(q[0]) || !q.slice(1, 4).every(Number.isFinite) || q[1] < 1 || q[1] > 8 || q[3] < 0 || q[3] > 7) return null; seen.add(q[0]); R.push([q[0], q[1] | 0, Math.round(q[2]), q[3] | 0]); }
  const x = {}; if (r.x && typeof r.x === 'object') for (const m of seen) if (Array.isArray(r.x[m])) x[m] = [0, 1, 2, 3].map(i => Math.min(999, Math.max(0, r.x[m][i] | 0))); const lim = (v, a, b) => Math.min(b, Math.max(a, v | 0));
  return { k: r.k, t: Math.round(r.t), g: r.g, tot: lim(r.tot, 1, 8), hum: lim(r.hum, 1, 8), low: r.low ? 1 : 0, u: String(r.u || 'points').replace(/[^a-z ]/gi, '').slice(0, 14), r: R, x };
}
/* returns what was new, so only that needs passing on */
function merge(S, o) {
  const out = { h: [], n: {} }; if (!o || typeof o !== 'object') return out;
  if (Array.isArray(o.h)) for (const q of o.h.slice(-MAX)) { const r = q && !S.k.has(q.k) && valid(q); if (r) { S.k.add(r.k); S.h.push(r); out.h.push(r); } } if (out.h.length) { S.h.sort((a, b) => a.t - b.t); while (S.h.length > MAX) S.k.delete(S.h.shift().k); S.c = null; }
  if (o.n && typeof o.n === 'object') for (const m in o.n) { const q = o.n[m]; if (!isCrew(m) || !q || !Number.isFinite(q.t) || q.t > Date.now() + 6e4) continue; if (S.n[m] && S.n[m].t >= q.t) continue; S.n[m] = out.n[m] = { n: cleanNick(q.n), by: isCrew(q.by) ? q.by : '', t: q.t }; }
  return out;
}
const some = o => o.h.length || Object.keys(o.n).length, nick = (S, m) => (S.n[m] && S.n[m].n) || NICK[m] || '';
/* one line per person: people beaten decides it, then wins, then win rate */
function table(S, g) {
  const T = {}; for (const r of S.h) if (!g || r.g === g) for (const [m, pl, sc, beat] of r.r) { const q = T[m] = T[m] || { m, beat: 0, w: 0, p: 0, best: null, u: r.u, last: 0 }; q.p++; q.beat += beat; if (pl === 1 && r.tot > 1) q.w++; if (g && (q.best === null || (r.low ? sc < q.best : sc > q.best))) q.best = sc; q.last = r.t; }
  return Object.values(T).sort((a, b) => b.beat - a.beat || b.w - a.w || b.w / b.p - a.w / a.p || a.last - b.last);
}
const top = (o, min) => { const l = Object.entries(o).sort((a, b) => b[1] - a[1]); return l.length && l[0][1] >= min && (l.length < 2 || l[1][1] < l[0][1]) ? l[0] : null; };   // somebody has to be out in front: a tie gives it to nobody
const name = m => (CREW.find(c => c.id === m) || { name: m }).name;
/* everything pinned to everyone: { member: [{ id, t: title, w: why, g }] } */
function awards(S) {
  if (S.c) return S.c; const A = Object.fromEntries(CREW.map(c => [c.id, []])), give = (m, id, t, w, g) => A[m].push({ id, t, w, g });
  for (const g in TITLES) { const l = table(S, g)[0]; if (l && (l.beat || l.w)) give(l.m, 'g:' + g, TITLES[g][0], TITLES[g][1], g); }
  const C = () => ({}), last = C(), second = C(), solo = C(), plays = C(), night = C(), nice = C(), mean = C(), kiss = C(), got = C(), kinds = {}, by = {}, run = {}, add = (o, m, n = 1) => { if (n) o[m] = (o[m] || 0) + n; }; let cherry = null;
  for (const r of S.h) {
    const real = r.hum > 1, worst = Math.max(...r.r.map(q => q[1])), hr = new Date(r.t).getHours();
    for (const [m, pl, , beat] of r.r) {
      add(plays, m); (kinds[m] = kinds[m] || {})[r.g] = (kinds[m][r.g] || 0) + 1; if (hr < 5) add(night, m); if (!real) { add(solo, m); continue; }
      const won = pl === 1; if (won && !cherry) cherry = m; if (!won && beat === 0) add(last, m); if (pl === 2 && r.tot > 2) add(second, m); run[m] = won ? Math.max(0, run[m] || 0) + 1 : Math.min(0, run[m] || 0) - 1; for (const [o, op] of r.r) if (o !== m && op < pl) add(by[m] = by[m] || {}, o);
    } for (const m in r.x) { add(nice, m, r.x[m][0]); add(mean, m, r.x[m][1]); add(kiss, m, r.x[m][2]); add(got, m, r.x[m][3]); }
  }
  const one = (o, min, id, t, w) => { const x = top(o, min); if (x) give(x[0], id, t, w(x[1])); };
  if (cherry) give(cherry, 'cherry', 'Popped the Cherry', 'Won the first ever game against real people. It was over quickly.');
  one(last, 3, 'last', 'Wooden Spoon, Bare Arse', n => `Dead last ${n} times, more than anyone.`); one(second, 3, 'second', 'Always the Bridesmaid, Never Getting Laid', n => `Second place ${n} times.`); one(solo, 5, 'solo', 'Plays With Himself', n => `${n} games alone with the bots. We can hear you.`);
  one(plays, 10, 'plays', 'Needs to Get Laid', n => `${n} games played. Go outside.`); one(night, 3, 'night', 'Up All Night, Nothing to Show for It', n => `${n} games between midnight and five.`);
  one(kiss, 5, 'kiss', 'Tongue on the First Date', n => `Threw ${n} kisses, not one of them asked for.`); one(mean, 10, 'mean', 'Certified Arsehole', n => `${n} wind-ups dished out.`); one(nice, 10, 'nice', 'Professional Arse-Kisser', n => `${n} compliments. What do you want?`); one(got, 10, 'got', 'Takes It Like a Champ', n => `On the receiving end ${n} times.`);
  for (const m in run) { if (run[m] >= 3) give(m, 'hot', 'On Heat', `${run[m]} wins in a row against real people.`); if (run[m] <= -5) give(m, 'dry', 'Dry Spell', `${-run[m]} games without a win. It happens to everyone, apparently.`); }
  for (const m in by) { const x = top(by[m], 4); if (x && x[1] > ((by[x[0]] || {})[m] || 0)) give(m, 'own', `${name(x[0])}’s Bitch`, `${name(x[0])} has finished above him ${x[1]} times.`); }
  for (const m in kinds) { const l = Object.values(kinds[m]), n = l.reduce((a, b) => a + b, 0); if (l.length >= 14) give(m, 'around', 'Gets Around', `Has done it with ${l.length} different games.`); if (n >= 8 && Math.max(...l) / n >= .6) give(m, 'pony', 'One-Trick Pony', 'Same game, same position, every single time.'); }
  return S.c = A;
}
/* one person: totals, best game, and how it stands against somebody */
function card(S, m, vs) {
  const all = table(S).find(q => q.m === m) || { p: 0, w: 0, beat: 0 }, gs = Object.keys(TITLES).map(g => [g, table(S, g).findIndex(q => q.m === m), table(S, g).find(q => q.m === m)]).filter(x => x[2] && (x[2].beat || x[2].w)).sort((a, b) => a[1] - b[1] || b[2].beat - a[2].beat || b[2].w - a[2].w), h = [0, 0];
  if (vs && vs !== m) for (const r of S.h) { const a = r.r.find(q => q[0] === m), b = r.r.find(q => q[0] === vs); if (a && b && a[1] !== b[1]) h[a[1] < b[1] ? 0 : 1]++; }
  return { ...all, fav: gs[0] ? gs[0][0] : null, vs: h, nick: nick(S, m), by: S.n[m] && S.n[m].n ? S.n[m].by : '', awards: awards(S)[m] || [] };
}
/* turn a table's result into a record. Bots don't get one. */
function record(room, res, fx) {
  const R = res.rank, pl = x => res.first ? R.indexOf(x) + 1 : R.filter(y => res.low ? y.score < x.score : y.score > x.score).length + 1, real = R.filter(x => !x.bot), seen = new Set(), r = [], x = {};
  for (const q of real) { if (!isCrew(q.member) || seen.has(q.member)) continue; seen.add(q.member); r.push([q.member, pl(q), q.score, real.filter(o => o !== q && pl(o) > pl(q)).length]); if (fx && fx[q.id]) x[q.member] = fx[q.id]; } if (!r.length) return null; const t = Date.now();
  return valid({ k: `${room.code}-${t.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, t, g: res.key, tot: R.length, hum: real.length, low: res.low, u: res.unit, r, x });
}
/* which titles changed hands between two sets of awards */
function moved(a, b) { const at = A => { const o = {}; for (const m in A) for (const q of A[m]) if (q.g) o[q.id] = [m, q]; return o; }, x = at(a), y = at(b), out = []; for (const k in y) if (!x[k] || x[k][0] !== y[k][0]) out.push({ m: y[k][0], from: x[k] ? x[k][0] : '', t: y[k][1].t, g: y[k][1].g }); for (const m in b) for (const q of b[m]) if (!q.g && !(a[m] || []).some(z => z.id === q.id && (z.t === q.t))) out.push({ m, from: '', t: q.t }); return out; }
root.Social = { TITLES, NICK, IDEAS, fresh, merge, some, nick, cleanNick, table, awards, card, record, moved, valid, name, MAX };
})(typeof window !== 'undefined' ? window : module.exports);
