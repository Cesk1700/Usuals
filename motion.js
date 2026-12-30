/* The Usuals: movement. One clock drives everything.
   Rig      a skeleton for each avatar: springs, breathing, gaze, elbows, and gestures that suit what the hands hold
   Fx       a full-screen canvas for particles with gravity: confetti, tomato, beer, sparks
   Dice     dice that are thrown, tumble and settle on the number the server rolled
   Sound    small synthesised effects, off until someone turns them on */
(function (root) {
'use strict';
const mq = matchMedia('(prefers-reduced-motion: reduce)'); let pref = null; try { pref = localStorage.getItem('usuals-motion'); } catch (e) {}
const calm = { get matches() { return pref === 'off'; }, asked: () => mq.matches, set(on) { pref = on ? 'on' : 'off'; try { localStorage.setItem('usuals-motion', pref); } catch (e) {} } }; document.documentElement.classList.toggle('calm', calm.matches);
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, out = t => 1 - Math.pow(1 - t, 3), hump = (t, a, b) => t <= 0 || t >= 1 ? 0 : t < a ? ease(t / a) : t > b ? ease((1 - t) / (1 - b)) : 1;
const noise = (s, t) => Math.sin(t * 1.13 + s * 7.1) * .5 + Math.sin(t * .47 + s * 3.7) * .32 + Math.sin(t * 2.31 + s * 1.3) * .18;
/* a damped spring: hz is how quick it is, z how much it wobbles (1 = not at all). Solved implicitly, so a slow frame can't blow it up. */
class Spring { constructor(x, hz, z) { this.x = x; this.v = 0; this.t = x; this.w = hz * TAU; this.z = z; } step(dt) { const k = this.w * this.w * dt; this.v = (this.v + k * (this.t - this.x)) / (1 + 2 * this.z * this.w * dt + k * dt); this.x += this.v * dt; return this.x; } }

/* ---------- where people look ---------- */
const mouse = { x: 0, y: 0, t: -1e9 };
addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = performance.now(); }, { passive: true });

/* ---------- gestures. Each returns offsets for one hand at time u (0 to 1). Coordinates are for the right hand; the left mirrors. ---------- */
const [RX, RY] = Av.REST[1];                                                 // where the right hand rests
const G = {
  sip:     { d: 3.6, f(u, r) { const k = hump(u, .3, .68); return { x: lerp(RX, 120, k), y: lerp(RY, 147, k), rot: -46 * k, pitch: -5 * hump(u, .36, .66), gaze: [0, .5 * hump(u, .1, .4)] }; } },
  swig:    { d: 3.8, f(u) { const k = hump(u, .3, .66); return { x: lerp(RX, 151, k), y: lerp(RY, 133, k), rot: -84 * k, pitch: -9 * hump(u, .36, .64) }; } },
  bite:    { d: 3.4, f(u) { const k = hump(u, .28, .7); return { x: lerp(RX, 116, k), y: lerp(RY, 141, k) + Math.sin(u * 60) * .8 * k, rot: -24 * k, pitch: 4 * k, chew: k }; } },
  film:    { d: 5.5, f(u) { const k = hump(u, .2, .84); return { x: lerp(RX, 131, k), y: lerp(RY, 143, k), rot: Math.sin(u * 7) * 3 * k, yaw: k * (.5 + .45 * Math.sin(u * 6)), gaze: [.9 * k, 0] }; } },
  phone:   { d: 5, f(u) { const k = hump(u, .16, .86); return { x: lerp(RX, 121, k), y: lerp(RY, 196, k) + (Math.sin(u * 90) > .93 ? 1 : 0) * k, rot: -10 * k, pitch: 7 * k, yaw: .35 * k, gaze: [.5 * k, 1 * k] }; } },
  shout:   { d: 3.4, f(u) { const k = hump(u, .22, .8); return { x: lerp(RX, 122, k), y: lerp(RY, 134, k), rot: -4 * k + Math.sin(u * 70) * 1.4 * k, pitch: -3 * k, shout: k, lean: 1.8 * k }; } },
  sing:    { d: 5, f(u) { const k = hump(u, .14, .88); return { x: lerp(RX, 113, k), y: lerp(RY, 158, k), rot: -14 * k, roll: Math.sin(u * 20) * 5 * k, pitch: -4 * k, chew: k * .7 }; } },
  clapper: { d: 2.8, f(u) { const k = hump(u, .25, .82), s = u > .5 && u < .54 ? 1 : 0; return { x: lerp(RX, 142, k), y: lerp(RY, 170, k) + s * 3, rot: 0, clap: u < .3 ? 0 : u < .48 ? -34 * ease((u - .3) / .18) : u < .52 ? -34 * (1 - (u - .48) / .04) : 0, gaze: [.5 * k, .4 * k] }; } },
  jab:     { d: 2.6, f(u) { const g = hump(u, .16, .86), j = Math.max(hump((u - .26) / .13, .3, .5), hump((u - .44) / .13, .3, .5)); return { x: lerp(RX, 122, g) - 16 * j, y: lerp(RY, 172, g) - 4 * j, rot: -8 * g, scale: 1 + .42 * j, lean: -1.5 * g - 3 * j, yaw: -.4 * j, guard: g }; } },
  slap:    { d: 2.2, f(u) { const k = hump(u, .3, .8); return { x: lerp(RX, 160, k), y: lerp(RY, 160, k), rot: k * (u < .42 ? 34 : -50 + 40 * hump((u - .42) * 1.7, .3, .4)) }; } },
  toss:    { d: 1.9, f(u) { const k = hump(u, .2, .9); return { x: RX + Math.sin(u * 66) * 4 * k * (u < .5 ? 1 : 0), y: lerp(RY, 196, k), rot: Math.sin(u * 66) * 12 * k * (u < .5 ? 1 : 0), fly: u > .5 ? Math.sin((u - .5) * TAU) * 26 : 0 }; } },
  swirl:   { d: 3.4, f(u) { const k = hump(u, .2, .82); return { x: lerp(RX, 146, k) + Math.cos(u * 34) * 3 * k, y: lerp(RY, 178, k), rot: Math.sin(u * 34) * 9 * k, pitch: 4 * k, gaze: [.6 * k, .5 * k] }; } },
  pump:    { d: 2.4, f(u) { const k = hump(u, .2, .85); return { x: RX, y: lerp(RY, 176, k) + Math.sin(u * 38) * 7 * k, rot: 0 }; } },
  flick:   { d: 2.4, f(u) { const k = hump(u, .2, .82); return { x: lerp(RX, 152, k), y: lerp(RY, 184, k), rot: Math.sin(u * 44) * 7 * k, yaw: .2 * k }; } },
  wave:    { d: 2.3, f(u) { const k = hump(u, .22, .8); return { x: lerp(RX, 172, k), y: lerp(RY, 121, k), rot: Math.sin(u * 32) * 17 * k, palm: k > .5, roll: 2.5 * k, smile: k }; } },
  chin:    { d: 5, f(u) { const k = hump(u, .14, .88); return { x: lerp(RX, 113, k), y: lerp(RY, 146, k), rot: -30 * k, roll: 3 * k, gaze: [-.6 * k, -.8 * k], brow: 2 * k }; } },
  fix:     { d: 2.4, f(u) { const k = hump(u, .3, .7); return { x: lerp(RX, 127, k), y: lerp(RY, 108, k), rot: -20 * k, pitch: 2 * k }; } },
};
const OF = { coffee: ['sip'], beer: ['sip'], tequila: ['swig'], camera: ['film'], phone: ['phone'], megaphone: ['shout'], mic: ['sing'], clapper: ['clapper'], glove: ['jab'], fish: ['slap'], bat: ['slap'], gamedice: ['toss'], flask: ['swirl'], plunger: ['pump'], cash: ['flick'], kebab: ['bite'], none: ['wave', 'chin'] };

/* ---------- one avatar ---------- */
let serial = 0; const memory = new Map(), rigs = new Map();
class Rig {
  constructor(el) {
    this.el = el; const q = c => [...el.getElementsByClassName(c)], one = c => q(c)[0]; this.seed = memory.has(el.dataset.k) ? memory.get(el.dataset.k).seed : ++serial * 1.37;
    Object.assign(this, { body: one('r-body'), torso: one('r-torso'), head: one('r-head'), hb: one('r-hb'), face: q('r-face'), jaw: one('r-jaw'), ear: one('r-ear'), hair: one('r-hair'), hat: one('r-hat'), eyes: q('eye'), ir: q('ir'), pend: q('r-pend'), gtr: one('r-gtr'), dna: one('r-dna'), drone: one('r-drone'), clap: one('clap'), shoutL: one('shout') });
    this.arm = [0, 1].map(i => { const h = one('r-h' + i); if (!h) return null; const u = one('r-u' + i), o = one('r-o' + i), it = one('r-i' + i); return { h, it, x: one('r-x' + i), ball: it && it.querySelector('.ball'), fist: h.querySelector('.fist'), palm: h.querySelector('.palm'), u: u ? [...u.children] : [], o: o ? [...o.children] : [] }; });
    this.key = (el.dataset.hold || 'none,none').split(','); this.lay = Av.LAYS.get(el.dataset.l) || []; this.B = Av.BUILD[el.dataset.build || 'regular'][1]; const m = (el.dataset.mood || '||').split('|'); this.party = m[1] === 'disco' || m[2] === 'headphones' || this.key.includes('glow'); this.moodFace = m[0];
    const M = memory.get(el.dataset.k); this.s = M ? M.s : { yaw: new Spring(0, 1.5, .8), pitch: new Spring(0, 1.7, .75), roll: new Spring(0, 1.4, .6), lean: new Spring(0, 1.2, .55), bx: new Spring(0, .8, .8), by: new Spring(0, 2.6, .42), gx: new Spring(0, 7, 1), gy: new Spring(0, 7, 1), hx0: new Spring(200 - RX, 3.1, .72), hy0: new Spring(RY, 3.1, .72), hr0: new Spring(0, 3, .6), hx1: new Spring(RX, 3.1, .72), hy1: new Spring(RY, 3.1, .72), hr1: new Spring(0, 3, .6), pend: new Spring(0, 1.15, .13), sc: new Spring(1, 6, .7) };
    this.n = M ? M.n : { blink: rnd(.5, 4), look: 0, gx: 0, gy: 0, next: rnd(1.2, 6), g: [null, null], act: null, lx: 0, ly: 0, dx: 0, dy: 0 }; if (el.dataset.k) memory.set(el.dataset.k, { seed: this.seed, s: this.s, n: this.n });
    this.vis = false; this.small = false; this.last = 0; this.pose = null;
  }
  play(name) { if (this.arm[0] || name === 'hit' || name === 'yes' || name === 'no') this.n.act = { name, t: 0, d: { cheer: 2.6, sad: 2.6, hit: .9, yes: 1, no: 1.2, greet: 2.3 }[name] || 1.5 }; else this.n.act = { name: name === 'sad' ? 'no' : 'yes', t: 0, d: 1.3 }; }
  tick(now, dt) {
    const s = this.s, n = this.n, t = now / 1000 + this.seed * 11, S = this.seed, P = this.pose; let yaw = 0, pitch = 0, roll = noise(S, t * .8) * 1.6, lean = noise(S + 2, t * .55) * .9, bx = noise(S + 5, t * .35) * 1.8, by = 0, gx = n.gx, gy = n.gy, sc = 1, shut = 0, chew = 0, brow = 0;
    /* gaze: follow the pointer when it is near and moving, otherwise glance about */
    if (now - mouse.t < 1800 && !this.small) { const b = this.box || (this.box = this.el.getBoundingClientRect()); const dx = mouse.x - (b.left + b.width / 2), dy = mouse.y - (b.top + b.height * .42), d = Math.hypot(dx, dy); if (d < 620) { gx = clamp(dx / 260, -1, 1); gy = clamp(dy / 260, -1, 1); } }
    if ((n.look -= dt) < 0) { n.look = rnd(.9, 4.2); const c = Math.random(); n.gx = c < .45 ? 0 : rnd(-1, 1); n.gy = c < .45 ? 0 : rnd(-.45, .5); }
    /* blinking: about every four seconds, sometimes twice, and usually when the eyes jump */
    if ((n.blink -= dt) < 0) { n.bt = 0; n.blink = Math.random() < .16 ? .24 : rnd(2.2, 6); } if (n.bt !== undefined) { n.bt += dt; const b = n.bt; shut = b < .07 ? b / .07 : b < .11 ? 1 : b < .23 ? 1 - (b - .11) / .12 : 0; if (b > .23) n.bt = undefined; }
    const br = Math.pow(.5 + .5 * Math.sin(t * 1.55), 1.35), H = [[200 - RX, RY, 0, 0], [RX, RY, 0, 0]], A = this.arm, beat = this.party ? Math.abs(Math.sin(now / 1000 * Math.PI * 2.06)) : 0;
    if (this.party) { by += -beat * 2.4; lean += Math.sin(now / 1000 * Math.PI * 1.03) * 1.9; pitch += beat * 2.4; }
    const hang = [noise(S + 8, t * .6) * 1.7, noise(S + 9, t * .6) * 1.7]; H[0][0] += hang[0] + lean; H[1][0] += hang[1] + lean; H[0][1] += -br * 1.7 + noise(S + 3, t * .7); H[1][1] += -br * 1.7 + noise(S + 4, t * .7); H[0][2] = noise(S + 6, t * .7) * 2.4; H[1][2] = noise(S + 7, t * .7) * 2.4;
    /* what each hand is up to */
    const ext = [{}, {}];
    if (A[0] && !P) {
      const gt = this.key[0] === 'guitar';
      if (gt) { const b = now / 1000 * 3.4, bar = Math.floor(b / 8) % 4, st = Math.sin(b * TAU) * (1 + .5 * Math.sin(b * .8)); H[0] = [84 + st * 2.4, 221 + st * 6, st * 9, 0]; H[1] = [[154, 189], [163, 183], [147, 193], [170, 178]][bar].concat([-28, 0]); H[1][0] += Math.sin(b * 22) * .5; pitch += 2 + Math.max(0, Math.sin(b * TAU / 2)) * 3.6; lean += Math.sin(b * 1.5) * 1.5; gx = lerp(gx, .7, .7); gy = lerp(gy, .8, .6); }
      else if (this.key.includes('controller') && this.key.includes('none')) { const c = this.key[0] === 'controller' ? 0 : 1, m = c ? 1 : -1, w = Math.sin(t * 9) * .6; H[c] = [100 + m * 21, 214 + w, m * 4 + Math.sin(t * 2.3) * 4, 0]; H[1 - c] = [100 - m * 21, 214 - w, -m * 4 + Math.sin(t * 2.3) * 4, 0]; ext[c].ix = -21; pitch += 6; gx *= .3; gy = .9; lean += Math.sin(t * 2.3) * 1.6; }
      for (let i = 0; i < 2; i++) {
        const k = this.key[i], m = i ? 1 : -1;
        if (k === 'basketball' || k === 'football') {                                 // toss and catch, with real gravity and a give in the wrist
          const T = k === 'football' ? 1.9 : 1.35, u = ((now / 1000 + S) % T) / T, a = .3, hgt = k === 'football' ? 20 : 44;
          if (u < a) { const v = u / a; H[i][1] += v < .45 ? 8 * Math.sin(v / .45 * Math.PI / 2) : lerp(8, -9, ease((v - .45) / .55)); n['sp' + i] = (n['sp' + i] || 0); ext[i].by = 0; }
          else { const v = (u - a) / (1 - a); ext[i].by = -4 * hgt * v * (1 - v); H[i][1] += lerp(-9, 0, Math.min(1, v * 2.4)); n['sp' + i] = (n['sp' + i] || 0) + dt * (k === 'football' ? -210 : 380); if (i && k === 'basketball') { gy = lerp(gy, -.3 - v * (1 - v) * 1.6, .7); gx = lerp(gx, .8, .5); } }
          ext[i].br = n['sp' + i];
        }
        if (k === 'club') { const T = .82, u = ((now / 1000 + S) % T) / T, tap = u < .14 ? Math.sin(u / .14 * Math.PI) : 0, dip = u > .8 ? (u - .8) / .2 : 0; H[i] = [i ? 150 : 50, 217 + dip * 3 - tap * 2, m * (dip * 2 - tap * 2.500), 0]; ext[i].gball = -4 * 30 * u * (1 - u); ext[i].gs = now * .24; if (!n.g[1 - i]) { gx = lerp(gx, m * .95, .75); gy = lerp(gy, .15 - u * (1 - u) * 2, .7); } }   // the ball meets the middle of the face, and the wrists give a little
        if (k === 'kettlebell') { const u = (now / 1000 + S) % 3.4 / 3.4; H[i][1] -= 42 * (u < .36 ? ease(u / .36) : u < .44 ? 1 : u < .86 ? 1 - ease((u - .44) / .42) : 0); }
        if (k === 'glow') { const b = now / 1000 * Math.PI * 2.06; H[i] = [i ? 158 + Math.sin(b) * 9 : 42 - Math.sin(b) * 9, 158 + Math.cos(b * 2) * 5, Math.sin(b) * 20, 0]; }
        if (k === 'cuffs') { ext[i].ir = s.pend.x * 2.4; }
        const g = n.g[i]; if (g) { g.t += dt / G[g.n].d; if (g.t >= 1) n.g[i] = null; else { const o = G[g.n].f(g.t, this); H[i] = [i ? o.x : 200 - o.x, o.y - br, (o.rot || 0) * m, 0]; if (o.scale) sc = o.scale; yaw += (o.yaw || 0) * m; if (o.gaze) { gx = lerp(gx, o.gaze[0] * m, Math.min(1, Math.abs(o.gaze[0]) + Math.abs(o.gaze[1]))); gy = lerp(gy, o.gaze[1], Math.min(1, Math.abs(o.gaze[0]) + Math.abs(o.gaze[1]))); } pitch += o.pitch || 0; roll += (o.roll || 0) * m; lean += (o.lean || 0) * m; chew = o.chew || 0; brow = o.brow || 0; ext[i].palm = o.palm; ext[i].clap = o.clap; ext[i].shout = o.shout; ext[i].iy = -(o.fly || 0); ext[i].scale = o.scale; } }
      }
      if (!n.act && (n.next -= dt) < 0 && !gt) { n.next = rnd(3.2, 8.5); const c = [0, 1].filter(i => OF[this.key[i]] && !n.g[1 - i] && !(this.key.includes('controller'))); if (c.length) { const i = c[Math.floor(Math.random() * c.length)], l = OF[this.key[i]]; if (this.key[i] !== 'none' || Math.random() < .4) n.g[i] = { n: l[Math.floor(Math.random() * l.length)], t: 0 }; } }
    }
    /* reactions to the game */
    const a = n.act; if (a) {
      a.t += dt; const u = a.t / a.d; if (u >= 1) n.act = null; else if (a.name === 'cheer') { const k = hump(u, .12, .82), j = Math.abs(Math.sin(a.t * 7.2)); by -= j * 9 * k; pitch -= 5 * k; if (A[0]) { H[0] = [lerp(H[0][0], 34 + Math.sin(a.t * 9) * 4, k), lerp(H[0][1], 108 - j * 7, k), lerp(H[0][2], -8, k), 0]; H[1] = [lerp(H[1][0], 166 + Math.sin(a.t * 8) * 4, k), lerp(H[1][1], 104 - j * 7, k), lerp(H[1][2], 8, k), 0]; } chew = k; }
      else if (a.name === 'sad') { const k = hump(u, .2, .8); pitch += 10 * k; by += 3.5 * k; yaw += Math.sin(a.t * 6.4) * .55 * k; gy = lerp(gy, .9, k); H[0][1] += 5 * k; H[1][1] += 5 * k; brow = -2 * k; shut = Math.max(shut, .35 * k); }
      else if (a.name === 'yes') { pitch += Math.sin(u * TAU * 1.5) * 7 * (1 - u); chew = .6 * (1 - u); } else if (a.name === 'no') { yaw += Math.sin(u * TAU * 2) * .9 * (1 - u); }
      else if (a.name === 'hit') { shut = u < .5 ? 1 : shut; } else if (a.name === 'greet' && A[1]) { const i = this.key[1] === 'none' || this.key[1] === 'guitar' ? 1 : this.key[0] === 'none' ? 0 : 1, o = G.wave.f(u); H[i] = [i ? o.x : 200 - o.x, o.y, o.rot * (i ? 1 : -1), 0]; ext[i].palm = o.palm && this.key[i] === 'none'; roll += o.roll; gx = 0; gy = 0; }
    }
    if (P) { for (const k in P) if (P[k] === undefined) delete P[k]; if (P.h0) H[0] = [...P.h0, P.r0 || 0, 0]; if (P.h1) H[1] = [...P.h1, P.r1 || 0, 0]; if (P.gx !== undefined) { gx = P.gx; gy = P.gy || 0; } lean += P.lean || 0; pitch += P.pitch || 0; by += P.by || 0; }
    /* springs: eyes first, the head follows, the body last */
    s.gx.t = gx; s.gy.t = gy; s.yaw.t = gx * .82 + yaw; s.pitch.t = gy * 3 + pitch; s.roll.t = roll - gx * 1.2; s.lean.t = lean; s.bx.t = bx; s.by.t = by; s.sc.t = sc; const vx0 = s.lean.x;
    H.forEach((h, i) => { s['hx' + i].t = h[0]; s['hy' + i].t = h[1]; s['hr' + i].t = h[2]; }); for (const k in s) if (k !== 'pend') s[k].step(dt);
    s.pend.t = -s.lean.x * .9 - s.yaw.x * 1.2; s.pend.v += -(s.lean.x - vx0) * 26 + (s.by.v * .02); s.pend.step(dt); s.pend.x = clamp(s.pend.x, -22, 22);
    this.draw(br, shut, chew, brow, ext, now);
  }
  draw(br, shut, chew, brow, ext, now) {
    const s = this.s, f = v => Math.round(v * 100) / 100, y = s.yaw.x, set = (e, v) => e && e.setAttribute('transform', v), sh = -br * 1.1;
    set(this.body, `translate(${f(s.bx.x)} ${f(s.by.x)}) rotate(${f(s.lean.x)} 100 250)`);
    set(this.torso, `translate(${f(-.4 * br)} ${f(-1.250 * br + 0)}) translate(100 250) scale(${f(1 + .009 * br)} ${f(1 + .006 * br)}) translate(-100 -250)`);
    const hd = `translate(${f(y * 2.2)} ${f(sh + s.pitch.x * .22)}) rotate(${f(s.roll.x + s.lean.x * -.5)} 100 142)`; set(this.head, hd); set(this.hb, `translate(${f(y * 1.1)} ${f(sh)}) rotate(${f(s.roll.x * .7)} 100 142)`);
    const px = f(y * 5.200), py = f(s.pitch.x * .62); for (const e of this.face) set(e, `translate(${px} ${py})`); set(this.jaw, `translate(${f(y * 1.6)} ${f(py * .4)})`); set(this.ear, `translate(${f(-y * 2.100)} ${f(-py * .5)})`); set(this.hair, `translate(${f(y * 1.500)} ${f(py * .35)}) rotate(${f(s.pend.x * .07)} 100 60)`); set(this.hat, `translate(${f(y * 1.700)} ${f(py * .3)}) rotate(${f(s.pend.x * .16)} 100 62)`);
    for (const e of this.ir) set(e, `translate(${f(s.gx.x * 2.300)} ${f(s.gy.x * 1.050)})`);
    const o = 1 - clamp(shut, 0, 1) * .93; for (const e of this.eyes) { const cx = this.ex || (this.ex = [84, 116]), i = this.eyes.indexOf(e); set(e, o > .995 ? '' : `translate(${this.eyes.length > 1 ? cx[i] : 84} 93.500) scale(1 ${f(o)}) translate(${this.eyes.length > 1 ? -cx[i] : -84} -93.500)`); }
    for (const e of this.pend) set(e, `rotate(${f(s.pend.x)} 100 160)`);
    if (this.arm[0]) for (let i = 0; i < 2; i++) {
      const a = this.arm[i], x = ext[i], H = [s['hx' + i].x, s['hy' + i].x], S1 = Av.shoulder(this.B, i), S0 = [S1[0], S1[1] + sh], g = Av.bend(S0, H, i ? 1 : -1), rot = s['hr' + i].x, L0 = this.lay; let nu = 0, no = 0;
      for (const q of L0) { const el = q[0] === 'u' ? a.u[nu++] : a.o[no++]; if (el) el.setAttribute('d', Av.limb(g, q, this.B.arm)); }
      set(a.h, `translate(${f(H[0])} ${f(H[1])})` + (x.scale ? ` scale(${f(s.sc.x)})` : '')); let fa = g.ang * 180 / Math.PI - 90; if (fa < -180) fa += 360; fa *= .92; set(a.fist, `rotate(${f(this.key[i] === 'none' || this.key[i] === 'guitar' ? fa : rot * .75)})`); set(a.palm, `rotate(${f(rot)})`);
      if (a.palm) { const p = !!x.palm; if (a.pv !== p) { a.pv = p; a.palm.setAttribute('display', p ? 'inline' : 'none'); a.fist.setAttribute('display', p ? 'none' : 'inline'); } }
      if (a.it) set(a.it, `translate(${f(x.ix ? (i ? x.ix : -x.ix) : 0)} ${f(x.iy || 0)}) rotate(${f(rot + (x.ir || 0))})`);
      if (a.ball) set(a.ball, `translate(0 ${f(x.by || 0)}) rotate(${f((x.br || 0) % 360)} 0 -22)`);
      if (a.x) { const m = i ? 1 : -1; const th = rot * Math.PI / 180, X = m * 33, Y = -70.500; set(a.x, `translate(${f(X * Math.cos(th) - Y * Math.sin(th))} ${f(X * Math.sin(th) + Y * Math.cos(th) + (x.gball || 0))}) rotate(${f((x.gs || 0) % 360)})`); }
    }
    if (this.clap) { const c = ext[0].clap || ext[1].clap || 0; set(this.clap, `rotate(${f(c)} -21 -34)`); } if (this.shoutL) this.shoutL.setAttribute('opacity', f(Math.max(ext[0].shout || 0, ext[1].shout || 0) * (.55 + .45 * Math.sin(now / 45))));
    if (this.gtr) set(this.gtr, `translate(${f(s.lean.x * .6)} ${f(sh * .8)}) rotate(${f(s.lean.x * .8 + s.roll.x * .3)} 98 212)`);
    if (this.drone) { const T = now / 1000, n = this.n, X = Math.sin(T * .9) * 13 + Math.sin(T * 2.1) * 3, Y = Math.sin(T * 1.35 + 1) * 8 + Math.sin(T * 5) * .7, v = X - n.dx; n.dx = X; n.dt = (n.dt || 0) * .9 + clamp(v * 16, -20, 20) * .1; set(this.drone, `translate(${f(X)} ${f(Y)}) rotate(${f(n.dt)})`); }
    if (this.dna) { const T = now / 1000 * 1.5, c = this.dna.children, W = i => 11 * Math.cos(i * .62 + T); for (let i = 0; i < 11; i++) { const w = W(i); c[i].setAttribute('d', `M${f(-w)} ${-40 + i * 8}h${f(2 * w)}`); } for (let q = 0; q < 2; q++) { let d = ''; for (let i = 0; i < 21; i++) d += `${i ? 'L' : 'M'}${f((q ? -1 : 1) * 11 * Math.cos(i * .31 + T))} ${-40 + i * 4}`; c[11 + q].setAttribute('d', d); } }
  }
}
const io = new IntersectionObserver(es => es.forEach(e => { const r = rigs.get(e.target); if (r) { r.vis = e.isIntersecting; r.small = e.boundingClientRect.width < 30; r.box = null; } e.target.classList.toggle('off', !e.isIntersecting); }), { rootMargin: '40px' });
function adopt(n) { if (n.nodeType !== 1) return; const l = n.matches && n.matches('svg.av') ? [n] : n.getElementsByClassName ? [...n.getElementsByClassName('av')] : []; for (const e of l) { if (e.classList.contains('rig') && !rigs.has(e) && !calm.matches) rigs.set(e, new Rig(e)); io.observe(e); } }
new MutationObserver(ms => { for (const m of ms) { m.addedNodes.forEach(adopt); m.removedNodes.forEach(n => { if (n.nodeType !== 1) return; for (const e of n.matches('svg.av') ? [n] : n.getElementsByClassName('av')) { rigs.delete(e); io.unobserve(e); } }); } }).observe(document.documentElement, { childList: true, subtree: true });
addEventListener('scroll', () => rigs.forEach(r => r.box = null), { passive: true, capture: true }); addEventListener('resize', () => rigs.forEach(r => r.box = null));
const each = (key, f) => rigs.forEach((r, e) => { if (e.dataset.k && (e.dataset.k === key || e.dataset.k.endsWith(':' + key))) f(r); });
const react = (key, what) => each(key, r => r.play(what)), shove = (key, dx, dy) => each(key, r => { r.s.roll.v += dx * 9; r.s.lean.v += dx * 4; r.s.yaw.v += dx * .5; r.s.pitch.v += dy * 6; r.s.by.v += 40; r.play('hit'); });

/* ---------- particles ---------- */
const cv = document.createElement('canvas'), cx = cv.getContext('2d'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true'); let parts = [], live = false;
const fit = () => { const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0); };
const wake = () => { if (!cv.parentNode) document.body.append(cv); if (!live) { fit(); live = true; } }; addEventListener('resize', () => live && fit());
const Fx = {
  add(p) { if (calm.matches) return; wake(); if (parts.length < 900) parts.push(Object.assign({ vx: 0, vy: 0, g: 900, life: 1.2, age: 0, r: 4, a: 0, va: 0, drag: .0, kind: 'dot' }, p)); },
  confetti(x, y, n = 90, spread = 1) { const C = ['#35523f', '#d8c08a', '#a94a40', '#8fb0cf', '#c99a94', '#24262a']; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + rnd(-.9, .9) * spread, v = rnd(260, 760); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 620, drag: 1.5, life: rnd(2.2, 3.8), kind: 'paper', c: C[i % 6], r: rnd(4, 8), a: rnd(0, 6), va: rnd(-9, 9), w: rnd(4, 9) }); } },
  splash(x, y, c, n = 22, v = 1) { for (let i = 0; i < n; i++) { const a = rnd(-Math.PI, 0), s = rnd(60, 330) * v; this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, c, r: rnd(1.5, 5.5), life: rnd(.4, 1), g: 980 }); } },
  text(x, y, t, c = '#35523f') { this.add({ x, y, vy: -58, g: 0, life: 1.3, kind: 'text', t, c }); },
};
function drawFx(dt) {
  if (!parts.length) { if (live) { cx.clearRect(0, 0, innerWidth, innerHeight); live = false; cv.remove(); } return; } cx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter(p => (p.age += dt) < p.life && p.y < innerHeight + 60);
  for (const p of parts) {
    const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt + (p.kind === 'paper' ? Math.sin(p.age * 5 + p.a) * .9 : 0); p.y += p.vy * dt; p.a += p.va * dt; cx.globalAlpha = clamp((p.life - p.age) * 3, 0, 1); cx.fillStyle = p.c;
    if (p.kind === 'paper') { cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.scale(1, Math.cos(p.age * p.w)); cx.fillRect(-p.r, -p.r * .45, p.r * 2, p.r * .9); cx.restore(); } else if (p.kind === 'text') { cx.font = '700 19px "Hanken Grotesk",system-ui,sans-serif'; cx.textAlign = 'center'; cx.lineWidth = 4; cx.strokeStyle = 'rgba(255,255,255,.95)'; cx.strokeText(p.t, p.x, p.y); cx.fillText(p.t, p.x, p.y); } else { const v = Math.min(3, Math.hypot(p.vx, p.vy) / 220); cx.save(); cx.translate(p.x, p.y); cx.rotate(Math.atan2(p.vy, p.vx)); cx.beginPath(); cx.ellipse(0, 0, p.r * (1 + v * .5), p.r / (1 + v * .22), 0, 0, TAU); cx.fill(); cx.restore(); }
  } cx.globalAlpha = 1;
}

/* ---------- dice ---------- */
const PIP = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[27, 27], [50, 50], [73, 73]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[29, 25], [71, 25], [29, 50], [71, 50], [29, 75], [71, 75]] };
const FACE = { 1: 'rotateY(0deg)', 2: 'rotateY(90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)', 5: 'rotateY(-90deg)', 6: 'rotateY(180deg)' }, SHOW = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
function cube(v, dark) { return `<span class="cube ${dark ? 'dk' : ''}" data-v="${v}"><span class="cb" style="transform:rotateX(${SHOW[v][0] - 7}deg) rotateY(${SHOW[v][1] + 9}deg)">${[1, 2, 3, 4, 5, 6].map(n => `<i style="transform:${FACE[n]} translateZ(calc(var(--z)/2))">${PIP[n].map(([x, y]) => `<b style="left:${x}%;top:${y}%"></b>`).join('')}</i>`).join('')}</span><u></u></span>`; }
function throwDice(box) {
  [...box.querySelectorAll('.cube')].forEach((el, i) => {
    const v = +el.dataset.v, [rx, ry] = SHOW[v], b = el.firstChild, end = `rotateX(${rx - 7}deg) rotateY(${ry + 9}deg)`; b.style.transform = end; if (calm.matches) return;
    const X = rnd(520, 900) * (Math.random() < .5 ? 1 : -1), Y = rnd(520, 900) * (Math.random() < .5 ? 1 : -1), D = 850 + i * 90; b.animate([{ transform: `rotateX(${rx + X}deg) rotateY(${ry + Y}deg)` }, { transform: `rotateX(${rx + X * .22}deg) rotateY(${ry + Y * .22}deg)`, offset: .55 }, { transform: end }], { duration: D, easing: 'cubic-bezier(.2,.5,.3,1)' });
    const dx = rnd(-90, -50), dy = rnd(-46, -20); el.animate([{ transform: `translate(${dx}px,${dy - 40}px)`, opacity: 0 }, { transform: `translate(${dx * .55}px,0)`, offset: .3, opacity: 1, easing: 'cubic-bezier(.2,.6,.4,1)' }, { transform: `translate(${dx * .28}px,-20px)`, offset: .48, easing: 'cubic-bezier(.6,0,.8,.4)' }, { transform: `translate(${dx * .1}px,0)`, offset: .66, easing: 'cubic-bezier(.2,.6,.4,1)' }, { transform: 'translate(0,-5px)', offset: .8, easing: 'cubic-bezier(.6,0,.8,.4)' }, { transform: 'none' }], { duration: D });
  }); Sound.play('dice');
}

/* ---------- moving things about ---------- */
function fly(html, from, to, o = {}) {                                       // an arc between two points on screen
  if (calm.matches) { o.done && o.done(); return; } const d = document.createElement('div'); d.className = 'flyer ' + (o.cls || ''); d.innerHTML = html; document.body.append(d); const D = o.d || 700, t0 = performance.now() + (o.delay || 0), arc = o.arc === undefined ? 90 : o.arc; d.style.opacity = 0;
  const f = t => { const u = clamp((t - t0) / D, 0, 1), k = o.linear ? u : ease(u), x = lerp(from[0], to[0], k), y = lerp(from[1], to[1], k) - arc * 4 * u * (1 - u); d.style.opacity = t < t0 ? 0 : 1; d.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${(o.spin || 0) * u}deg) scale(${lerp(o.s0 || 1, o.s1 || 1, u)})`; if (u < 1) requestAnimationFrame(f); else { d.remove(); o.done && o.done(to); } }; requestAnimationFrame(f);
}
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const count = (el, a, b, d = 700) => { if (!el || a === b) return; const t0 = performance.now(), f = t => { const u = Math.min(1, (t - t0) / d); el.textContent = Math.round(lerp(a, b, out(u))); if (u < 1) requestAnimationFrame(f); }; f(t0); };

/* ---------- sound ---------- */
let ac = null; const Sound = {
  on: false, play(n) {
    if (window.Live) Live.beat(n);
    if (!this.on) return; if (navigator.vibrate && ({ hit: 1, kick: 1, save: 1, cup: 1, win: 1, wrong: 1, dice: 1 })[n]) navigator.vibrate(n === 'win' ? [20, 60, 30] : n === 'dice' ? [8, 60, 8, 60, 8] : 14); try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const T = ac.currentTime, tone = (f, t, d, v = .12, type = 'sine', f2) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, T + t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + t + d); g.gain.setValueAtTime(v, T + t); g.gain.exponentialRampToValueAtTime(.0008, T + t + d); o.connect(g).connect(ac.destination); o.start(T + t); o.stop(T + t + d); }, hiss = (t, d, v, f, q = 1, f2) => { const b = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length); const s = ac.createBufferSource(), F = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; F.type = 'bandpass'; F.frequency.setValueAtTime(f, T + t); if (f2) F.frequency.exponentialRampToValueAtTime(f2, T + t + d); F.Q.value = q; g.gain.value = v; s.connect(F).connect(g).connect(ac.destination); s.start(T + t); };
      ({ dice: () => [0, .13, .27, .36, .46, .55].forEach((t, i) => hiss(t, .045, .5 - i * .06, 2100 + i * 160, 3)), right: () => { tone(660, 0, .14); tone(990, .09, .24); }, wrong: () => tone(210, 0, .28, .14, 'triangle', 130), kick: () => { tone(150, 0, .14, .4, 'sine', 50); hiss(0, .05, .4, 900); }, net: () => hiss(0, .3, .35, 3200, .7), save: () => { tone(190, 0, .1, .35, 'sine', 80); }, crowd: () => hiss(0, 1.6, .22, 700, .5, 1000), putt: () => { tone(900, 0, .04, .16, 'triangle'); hiss(0, .03, .3, 2600, 2); }, cup: () => { tone(420, 0, .06, .16, 'triangle'); tone(310, .07, .1, .13, 'triangle'); }, splash: () => hiss(0, .5, .45, 900, .6, 380), place: () => { tone(320, 0, .05, .16, 'triangle'); hiss(0, .03, .3, 1500, 2); }, card: () => hiss(0, .09, .2, 4200, .8), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .11, .32, .1)), sink: () => tone(420, 0, 1.4, .06, 'sine', 90), hit: () => { hiss(0, .14, .5, 500, .8); tone(120, 0, .12, .25, 'sine', 60); }, key: () => hiss(0, .025, .16, 2500, 2) }[n] || (() => {}))();
    } catch (e) { this.on = false; }
  } };

/* ---------- the clock ---------- */
const Q = { q: 1, n: 0 }, hooks = new Set(); let prev = performance.now(), frame = 0, slow = 0, skip = 1, calmFor = 0, ups = 0;
function loop(now) {
  const raw = now - prev; prev = now; const dt = Math.min(.05, raw / 1000); frame++; slow = slow * .95 + (raw > 42 ? 1 : 0) * .05; if (frame % 45 === 0) { skip = slow > .7 ? 2 : 1; if (slow > .45 && Q.q > .5 && now > 5000) { Q.q = Math.max(.5, Q.q - .2); Q.n++; calmFor = 0; } else if (slow < .03 && Q.q < 1 && ups < 3 && ++calmFor > 7) { Q.q = Math.min(1, Q.q + .2); Q.n++; ups++; calmFor = 0; } }   // drop to half rate for avatars on slow machines
  let i = 0; for (const r of rigs.values()) { if (!r.vis) continue; i++; const every = r.small ? 2 : skip; if ((frame + i) % every) continue; r.tick(now, Math.min(.12, raw / 1000 * every)); }
  for (const h of hooks) h(now, dt); drawFx(dt); requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
root.Motion = { Q, rigs, react, shove, each, Fx, cube, throwDice, fly, mid, count, Sound, hooks, Spring, calm, rnd, clamp, lerp, ease, out, hump, noise, TAU };
})(window);
