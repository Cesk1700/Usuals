/* The room itself: slow stage light and smoke that take the colour of whatever is being played, rose petals, and a beat when something happens.
   One small shader at a third of the resolution and at most 30 frames a second; it stops when the page is hidden or animations are off. */
window.Live = (() => {
const calm = () => window.Motion && Motion.calm.matches, D = document, H = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1.6));
const MOOD = { home: ['#1a060c', '#7a1028', '#ff5a5f'], closet: ['#1a0a12', '#5b1a3c', '#ff9a7a'], poker: ['#07130e', '#0f4a34', '#e8b46a'], beef: ['#0b0f16', '#1d3346', '#ff6a4a'], isl: ['#06141a', '#0f4c58', '#ffd08a'], pins: ['#060816', '#1c2a66', '#6fb0ff'], geo: ['#120c08', '#5a3a1c', '#ffd79a'], history: ['#160b0a', '#6a2f22', '#ffb27a'], timeline: ['#061214', '#13505a', '#8fe8e0'], hilo: ['#170609', '#6a1424', '#ffc27a'], ballpark: ['#080c1a', '#24386e', '#9db8ff'], brains: ['#120a08', '#5a2a1c', '#ffb48a'], deep: ['#020c14', '#0a4460', '#6fd8f0'], mix: ['#140a05', '#6a3c12', '#ffb04a'], football: ['#050d0c', '#12463a', '#f4f0d8'], movies: ['#0f0716', '#472066', '#d0a0ff'], rap: ['#14040e', '#6e1244', '#ff6aa0'], likely: ['#160707', '#6a1c16', '#ffa44a'], pens: ['#050b16', '#173a5c', '#f4f0e0'], golf: ['#0d0f08', '#3a5a20', '#ffb870'] };
MOOD.hole = MOOD.golf; MOOD.dive = MOOD.deep; MOOD.film = MOOD.movies; MOOD.order = MOOD.timeline; MOOD.groups = MOOD.brains; MOOD.ten = MOOD.mix; MOOD.word = MOOD.home;
let cv, gl, U = {}, cur = MOOD.home.map(H), to = cur, hit = 0, hue = [1, .35, .35], last = 0, px = .5, py = .4, tx = .5, ty = .4, key = '', pet = [], pc, pg, im = [], raf = 0, t0 = performance.now(), W = 0, Q = 0;
const FS = `precision mediump float;uniform vec2 r;uniform float t,h;uniform vec3 a,b,c,hc;uniform vec2 m;
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 q=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+1.,vec2(127.1,311.7))))*43758.5453);return mix(mix(q.x,q.y,f.x),mix(q.z,q.w,f.x),f.y);}
float s(vec2 p){float v=0.,k=.5;for(int i=0;i<4;i++){v+=k*n(p);p=p*2.03+vec2(1.7,9.2);k*=.5;}return v;}
float beam(vec2 u,float x,float an,float w){vec2 d=u-vec2(x,1.25);float q=atan(d.x,-d.y)-an;return exp(-q*q/w)*smoothstep(1.9,.1,length(d));}
void main(){vec2 u=gl_FragCoord.xy/r,p=vec2(u.x*r.x/r.y,u.y);float sm=s(p*1.7+vec2(t*.03,-t*.045)+s(p*2.3-t*.02)*.9);
vec3 q=mix(a,b,smoothstep(-.1,1.15,u.y)*.62+sm*.34);
float l=beam(u,.18,.34+.20*sin(t*.21),.020)+beam(u,.84,-.36+.18*sin(t*.17+2.),.016)+.7*beam(u,.5,.5*sin(t*.11+4.),.012);
q+=c*l*(.11+.34*sm)*(.85+h*1.3);q+=b*.26*exp(-6.*length((u-m)*vec2(r.x/r.y,1.)));q+=hc*h*h*(.10+.40*sm)*smoothstep(1.2,.0,length(u-vec2(.5,.45)));
q*=.62+.5*smoothstep(1.25,.25,length(u-vec2(.5,.55)));q=pow(q,vec3(.72));q+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+t)*43758.5)-.5)*.018;gl_FragColor=vec4(q,1.);}`;
function init() {
  cv = D.createElement('canvas'); cv.id = 'live'; cv.setAttribute('aria-hidden', 'true'); D.body.prepend(cv); pc = D.createElement('canvas'); pc.id = 'petals'; pc.setAttribute('aria-hidden', 'true'); D.body.append(pc); pg = pc.getContext('2d');
  gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); if (gl) {
    const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; }, P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, 'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}')); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) gl = null; else { gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const v = gl.getAttribLocation(P, 'v'); gl.enableVertexAttribArray(v); gl.vertexAttribPointer(v, 2, gl.FLOAT, false, 0, 0); for (const k of 'rthabcm'.split('').concat('hc')) U[k] = gl.getUniformLocation(P, k); } }
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
  for (let i = 0; i < 4; i++) { const g = new Image(); g.src = `img/petal${i}.webp`; im.push(g); }
  size(); addEventListener('resize', size); addEventListener('pointermove', e => { tx = e.clientX / innerWidth; ty = 1 - e.clientY / innerHeight; }, { passive: true }); D.addEventListener('visibilitychange', run); run();
}
function size() { W = innerWidth; const k = Math.min(.34, 460 / Math.max(innerWidth, innerHeight)); cv.width = Math.max(2, innerWidth * k); cv.height = Math.max(2, innerHeight * k); if (gl) gl.viewport(0, 0, cv.width, cv.height); const d = Math.min(1.5, devicePixelRatio || 1); pc.width = innerWidth * d; pc.height = innerHeight * d; Q = d; frame(performance.now(), 1); }
const run = () => { cancelAnimationFrame(raf); if (!D.hidden) raf = requestAnimationFrame(tick); };
/* the game comes first: if frames start running late the light slows down, and if that isn't enough it holds still except when the scene changes or something happens */
let gap = 17, prev = 0, tier = 0, chk = 0, moved = 0;
function tick(now) {
  raf = requestAnimationFrame(tick); const d = now - prev; prev = now; if (d < 250) gap += (d - gap) * .05; if (now - chk > 900) { chk = now; if (gap > 37 && tier < 2) { tier++; gap = 25; } }
  if (calm()) return; const busy = hit > .02 || now - moved < 2600; if (tier === 2 && !busy && !pet.length && key !== 'home') return; if (now - last < (tier === 0 ? 31 : tier === 1 || busy ? 66 : 200)) return; frame(now);
}
function frame(now, still) {
  const dt = Math.min(.1, (now - last) / 1000), t = (now - t0) / 1000 + 20; last = now; hit = Math.max(0, hit - dt * .9); const k = still ? 1 : 1 - Math.exp(-dt * 1.6); cur = cur.map((c, i) => c.map((v, j) => v + (to[i][j] - v) * k)); px += (tx - px) * Math.min(1, dt * 2.5); py += (ty - py) * Math.min(1, dt * 2.5);
  if (gl) { gl.uniform2f(U.r, cv.width, cv.height); gl.uniform1f(U.t, t); gl.uniform1f(U.h, hit); gl.uniform3fv(U.a, cur[0]); gl.uniform3fv(U.b, cur[1]); gl.uniform3fv(U.c, cur[2]); gl.uniform3fv(U.hc, hue); gl.uniform2f(U.m, px, py); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /* petals: a handful on the front page, a shower when somebody wins */
  const want = key === 'home' && scrollY < innerHeight * .9 ? (tier === 2 ? 0 : W < 760 ? 7 : 13) : 0; if (!pet.length && !want) { if (pc.d) { pg.clearRect(0, 0, pc.width, pc.height); pc.d = 0; } return; }
  while (pet.filter(p => !p.once).length < want) pet.push(petal(!pc.d)); pg.setTransform(Q, 0, 0, Q, 0, 0); pg.clearRect(0, 0, W, innerHeight); pc.d = 1;
  pet = pet.filter(p => { p.y += p.v * dt * (want || p.once ? 1 : 9); p.x += (Math.sin(t * p.f + p.p) * 26 + 12) * dt * p.z; p.a += p.w * dt; if (p.y > innerHeight + 60) return !p.once && want ? Object.assign(p, petal()) : false; const s = p.s, f = Math.cos(t * p.f * 1.7 + p.p), g = im[p.i]; if (!g.complete || !g.naturalWidth) return true; pg.save(); pg.globalAlpha = p.o; pg.translate(p.x, p.y); pg.rotate(p.a); pg.scale(1, .35 + .65 * Math.abs(f)); pg.drawImage(g, -s / 2, -s / 2, s, s); pg.restore(); return true; });
}
const petal = any => { const z = .5 + Math.random() ** 2 * 1.3; return { x: Math.random() * W * 1.1 - W * .1, y: any ? Math.random() * innerHeight : -40 - Math.random() * 200, v: 34 * z + 14, z, s: 20 * z + 10, a: Math.random() * 6, w: Math.random() - .5, f: .5 + Math.random() * .7, p: Math.random() * 6, i: Math.random() * 4 | 0, o: z > 1.5 ? .75 : .92 }; };
const BEAT = { win: [1.25, [1, .75, .35]], right: [.75, [.35, .95, .5]], wrong: [.7, [1, .12, .16]], net: [1, [1, .85, .6]], crowd: [.8, [1, .85, .6]], save: [.8, [.5, .7, 1]], cup: [1, [.6, 1, .5]], dice: [.35, [1, .6, .4]], kick: [.3, [1, .9, .8]], splash: [.5, [.4, .8, 1]] };
return {
  mood(k) { k = MOOD[k] ? k : 'home'; if (k === key) return; key = k; moved = performance.now(); to = MOOD[k].map(H); D.documentElement.dataset.mood = k; },
  beat(n) { const b = BEAT[n]; if (b && !calm()) { hit = Math.max(hit, b[0]); hue = b[1]; if (n === 'win') this.shower(36); } },
  shower(n = 40) { if (!calm()) for (let i = 0; i < n; i++) pet.push(Object.assign(petal(), { once: 1, y: -30 - Math.random() * innerHeight * .9, v: 90 + Math.random() * 130 })); },
  /* the title card before a game */
  intro(k, name, line, heads) { if (calm() || D.hidden) return; let e = D.getElementById('intro'); if (e) e.remove(); e = D.createElement('div'); e.id = 'intro'; e.innerHTML = `<i style="background-image:url(img/${k}.webp)"></i><div><h2>${name}</h2><p>${line}</p><span>${heads}</span></div>`; D.body.append(e); setTimeout(() => e.classList.add('out'), 1500); setTimeout(() => e.remove(), 2000); },
  init() { init(); this.mood('home'); }
};
})();
if (document.body) Live.init(); else addEventListener('DOMContentLoaded', () => Live.init());
/* cards lean towards the pointer */
if (matchMedia('(hover:hover)').matches) { let el = null; addEventListener('pointermove', e => { const c = e.target.closest && e.target.closest('.gm,.sus .fr,.rs .mug'); if (el && el !== c) el.style.removeProperty('--rx'), el.style.removeProperty('--ry'); el = c; if (!c || (window.Motion && Motion.calm.matches)) return; const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; c.style.setProperty('--rx', ((.5 - y) * 9).toFixed(2) + 'deg'); c.style.setProperty('--ry', ((x - .5) * 11).toFixed(2) + 'deg'); c.style.setProperty('--mx', (x * 100).toFixed(0) + '%'); c.style.setProperty('--my', (y * 100).toFixed(0) + '%'); }, { passive: true }); }
