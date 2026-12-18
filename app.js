(function () {
'use strict';

/* ───────────── helpers ───────────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rand = (a, b) => a + Math.random() * (b - a);
const map = (v, a, b, c, d) => c + (v - a) / (b - a) * (d - c);
const NS = 'http://www.w3.org/2000/svg';
const E = (tag, attrs, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};

let name = 'Samiksha';
const live = [];
const track = a => { live.push(a); return a; };
const killLive = () => live.splice(0).forEach(a => a.pause());

function setName(v) {
  name = (v || '').trim() || 'Samiksha';
  $$('.nm').forEach(e => { e.textContent = name; });
}

/* title letters */
'Happy Birthday'.split('').forEach(c => {
  const s = document.createElement('span');
  s.className = 'ch';
  s.textContent = c === ' ' ? '\u00a0' : c;
  $('#hbd').appendChild(s);
});

/* DOM confetti (anime.js) */
const fx = $('#fx');
function confetti(x, y, n = 60, spread = 1) {
  const cols = ['#ff5c8a', '#ffd36e', '#64C1BB', '#8f7bff', '#ff9a5c', '#ffffff'];
  for (let i = 0; i < n; i++) {
    const el = document.createElement('div');
    el.className = 'cf';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.background = cols[i % cols.length];
    fx.appendChild(el);
    anime({
      targets: el,
      translateX: rand(-280, 280) * spread,
      translateY: [
        { value: -rand(120, 380), duration: 500, easing: 'easeOutQuad' },
        { value: rand(160, 520), duration: 1100, easing: 'easeInQuad' }
      ],
      rotate: rand(-720, 720),
      opacity: [{ value: 1, duration: 900 }, { value: 0, duration: 700 }],
      complete: () => el.remove()
    });
  }
}

/* ───────────── simplex noise ───────────── */
function makeNoise() {
  const perm = new Uint8Array(512), p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const g = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  return function (xin, yin) {
    let n0 = 0, n1 = 0, n2 = 0;
    const s = (xin + yin) * F2, i = Math.floor(xin + s), j = Math.floor(yin + s);
    const t = (i + j) * G2, x0 = xin - (i - t), y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) { const gi = g[perm[ii + perm[jj]] & 7]; t0 *= t0; n0 = t0 * t0 * (gi[0] * x0 + gi[1] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) { const gi = g[perm[ii + i1 + perm[jj + j1]] & 7]; t1 *= t1; n1 = t1 * t1 * (gi[0] * x1 + gi[1] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) { const gi = g[perm[ii + 1 + perm[jj + 1]] & 7]; t2 *= t2; n2 = t2 * t2 * (gi[0] * x2 + gi[1] * y2); }
    return 70 * (n0 + n1 + n2);
  };
}

/* ───────────── three.js core ───────────── */
let GL = true;
const canvas = $('#gl');
let renderer, camera;
const worlds = {};
const view = { w: 10, h: 10 };
const pointer = { x: 0, y: 0 };
let activeWorld = null;

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
  camera.position.z = 10;
  worlds.flower = new THREE.Scene();
  worlds.balloons = new THREE.Scene();
  worlds.fire = new THREE.Scene();
} catch (err) { GL = false; }

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.4, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const flower = { group: null, geos: [], mat: null, progress: 0, N: 2400, edge: 1 };
const balloons = [];
const pickables = [];
let gift, lidPivot, giftOpen = false, popped = 0;
const bursts = [];
let stars = [];
let dotTex;

function layoutFlower() {
  if (!GL || !flower.group) return;
  const s = Math.min(view.w, view.h) * 0.42 / flower.edge;
  flower.group.scale.setScalar(s);
  flower.group.position.y = view.h * 0.13;
}

function resize() {
  if (!GL) return;
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  view.h = 2 * 10 * Math.tan(THREE.MathUtils.degToRad(30));
  view.w = view.h * camera.aspect;
  layoutFlower();
}

/* generative simplex flower */
function buildFlower() {
  if (!GL) return;
  flower.group.children.slice().forEach(c => flower.group.remove(c));
  flower.geos.forEach(g => g.dispose());
  flower.geos = [];
  if (flower.mat) flower.mat.dispose();
  flower.mat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: .9,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide
  });
  const noise = makeNoise();
  const count = Math.round(rand(3, 5)), stems = Math.round(rand(5, 8)), N = flower.N;
  const range = rand(.008, .016), delta = rand(.0003, .0008), baseHue = Math.random() * 360;
  const walks = [];
  let edge = 0;
  for (let i = 0; i < count; i++) {
    const xs = new Float32Array(N), ys = new Float32Array(N);
    let x = Math.random() > .5 ? 0 : rand(-1, 1), y = Math.random() > .5 ? 0 : rand(-1, 1);
    let dir = (i / count) * (Math.PI * 2 / stems), time = i * 1000;
    for (let s = 0; s < N; s++) {
      time += delta;
      dir += map(noise(time, 0), -1, 1, -range, range);
      const sp = map(noise(time, 1000), -1, 1, 0, .01);
      x += Math.cos(dir) * sp; y += Math.sin(dir) * sp;
      xs[s] = x; ys[s] = y;
      edge = Math.max(edge, Math.abs(x), Math.abs(y));
    }
    walks.push({ xs, ys });
  }
  flower.edge = Math.max(edge, .5);
  const depth = 3, color = new THREE.Color();
  walks.forEach((wk, i) => {
    const verts = new Float32Array(N * 2 * 3), cols = new Float32Array(N * 2 * 3), idx = new Uint16Array((N - 1) * 6);
    for (let s = 0; s < N; s++) {
      const a = Math.max(0, s - 1), b = Math.min(N - 1, s + 1);
      let dx = wk.xs[b] - wk.xs[a], dy = wk.ys[b] - wk.ys[a];
      const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const p = s / (N - 1);
      const w = flower.edge * (0.0022 + 0.006 * Math.sin(Math.PI * p));
      const z = map(p, 0, 1, -depth / 2, depth / 2);
      const o = s * 6;
      verts[o] = wk.xs[s] - dy * w; verts[o + 1] = wk.ys[s] + dx * w; verts[o + 2] = z;
      verts[o + 3] = wk.xs[s] + dy * w; verts[o + 4] = wk.ys[s] - dx * w; verts[o + 5] = z;
      const hue = ((baseHue + map(i, 0, count, -70, 70) + p * 40) % 360 + 360) % 360;
      color.setHSL(hue / 360, 1, .2 + .3 * Math.sin(Math.PI * p));
      cols[o] = cols[o + 3] = color.r; cols[o + 1] = cols[o + 4] = color.g; cols[o + 2] = cols[o + 5] = color.b;
      if (s < N - 1) {
        const q = s * 6, v = s * 2;
        idx[q] = v; idx[q + 1] = v + 1; idx[q + 2] = v + 2;
        idx[q + 3] = v + 1; idx[q + 4] = v + 3; idx[q + 5] = v + 2;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    flower.geos.push(g);
    for (let k = 0; k < stems; k++) {
      const m = new THREE.Mesh(g, flower.mat);
      m.rotation.z = k * Math.PI * 2 / stems;
      m.frustumCulled = false;
      flower.group.add(m);
    }
  });
  flower.progress = 0;
  layoutFlower();
}
function growFlower() {
  if (!GL) return;
  buildFlower();
  track(anime({ targets: flower, progress: [0, 1], duration: 7500, easing: 'easeOutCubic' }));
}
function updateFlower(dt, t) {
  const n = Math.floor(flower.progress * (flower.N - 1)) * 6;
  flower.geos.forEach(g => g.setDrawRange(0, n));
  flower.group.rotation.z += dt * 0.06;
  flower.group.rotation.x = Math.cos(t * .6) * .12;
  flower.group.rotation.y = Math.sin(t * .6) * -.12;
}

/* particles / bursts */
function burst(world, pos, o = {}) {
  const n = o.n || 70, speed = o.speed || 3, grav = o.grav ?? 3, max = o.max || 1.4, drag = o.drag || 0;
  const palette = (o.palette || ['#ff5c8a', '#ffd36e', '#64C1BB', '#8f7bff', '#ff9a5c', '#ffffff']).map(c => new THREE.Color(c));
  const p = new Float32Array(n * 3), c = new Float32Array(n * 3), v = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.acos(rand(-1, 1)), sp = speed * rand(.3, 1);
    v[i * 3] = Math.sin(ph) * Math.cos(th) * sp;
    v[i * 3 + 1] = Math.sin(ph) * Math.sin(th) * sp;
    v[i * 3 + 2] = Math.cos(ph) * sp;
    const col = palette[i % palette.length];
    c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.PointsMaterial({
    size: o.size || .22, map: dotTex, vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending
  });
  const pts = new THREE.Points(g, m);
  pts.position.copy(pos);
  pts.frustumCulled = false;
  world.add(pts);
  bursts.push({ pts, vel: v, n, life: 0, max, grav, drag, world });
}
function updateBursts(dt) {
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life += dt;
    const arr = b.pts.geometry.attributes.position.array, k = 1 - b.drag * dt;
    for (let j = 0; j < b.n; j++) {
      const o = j * 3;
      b.vel[o + 1] -= b.grav * dt;
      if (b.drag) { b.vel[o] *= k; b.vel[o + 1] *= k; b.vel[o + 2] *= k; }
      arr[o] += b.vel[o] * dt; arr[o + 1] += b.vel[o + 1] * dt; arr[o + 2] += b.vel[o + 2] * dt;
    }
    b.pts.geometry.attributes.position.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, 1 - b.life / b.max);
    if (b.life >= b.max) {
      b.world.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1);
    }
  }
}

function makeStars(world, n, size) {
  const p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = rand(-34, 34); p[i * 3 + 1] = rand(-22, 22); p[i * 3 + 2] = rand(-32, -6); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.PointsMaterial({ size, map: dotTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff });
  const s = new THREE.Points(g, m);
  world.add(s); stars.push(s);
}

/* balloons world */
const BCOL = [0xff4d7d, 0xffc83d, 0x3dd6c6, 0x8f7bff, 0xff8a4d, 0x5cc8ff, 0xff7ad9, 0x7dff8a];
function setupBalloons() {
  const w = worlds.balloons;
  w.add(new THREE.AmbientLight(0xffffff, .75));
  const d = new THREE.DirectionalLight(0xffffff, .9); d.position.set(3, 6, 8); w.add(d);
  makeStars(w, 160, .16);
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group();
    const col = BCOL[i % BCOL.length];
    const body = new THREE.Mesh(new THREE.SphereGeometry(.62, 24, 24), new THREE.MeshPhongMaterial({ color: col, shininess: 90, specular: 0x999999 }));
    body.scale.set(1, 1.2, 1);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(.09, .17, 8), new THREE.MeshPhongMaterial({ color: col }));
    knot.position.y = -.78; knot.rotation.x = Math.PI;
    const pts = []; for (let k = 0; k <= 10; k++) pts.push(new THREE.Vector3(Math.sin(k * .6) * .08, -.86 - k * .17, 0));
    const str = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 }));
    g.add(body, knot, str);
    const sc = rand(.8, 1.25); g.scale.setScalar(sc);
    const b = { group: g, baseX: rand(-1, 1), y: rand(-view.h / 2 - 2, view.h / 2 + 2), speed: rand(.45, 1.0), phase: rand(0, 6.28), popped: false, timer: 0, color: col, z: rand(-3.5, .5), sc };
    body.userData.balloon = b;
    balloons.push(b); pickables.push(body);
    w.add(g);
  }
  /* gift */
  gift = new THREE.Group();
  const M = c => new THREE.MeshPhongMaterial({ color: c, shininess: 60 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.3, 1.8), M(0xff4d7d)); base.position.y = .65;
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(.34, 1.32, 1.84), M(0xffd36e)); r1.position.y = .65;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(1.84, 1.32, .34), M(0xffd36e)); r2.position.y = .65;
  lidPivot = new THREE.Group(); lidPivot.position.set(0, 1.3, -.9);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(2, .34, 2), M(0xff7aa2)); lid.position.set(0, .17, .9);
  const l1 = new THREE.Mesh(new THREE.BoxGeometry(.34, .36, 2.04), M(0xffd36e)); l1.position.set(0, .17, .9);
  const l2 = new THREE.Mesh(new THREE.BoxGeometry(2.04, .36, .34), M(0xffd36e)); l2.position.set(0, .17, .9);
  const bowA = new THREE.Mesh(new THREE.TorusGeometry(.26, .08, 10, 20), M(0xffd36e)); bowA.position.set(-.26, .5, .9); bowA.rotation.set(0, 0, .6);
  const bowB = bowA.clone(); bowB.position.x = .26; bowB.rotation.z = -.6;
  lidPivot.add(lid, l1, l2, bowA, bowB);
  gift.add(base, r1, r2, lidPivot);
  gift.userData.isGift = true;
  [base, r1, r2, lid, l1, l2, bowA, bowB].forEach(m => { m.userData.gift = true; pickables.push(m); });
  w.add(gift);
}
function updateBalloons(dt, t) {
  balloons.forEach(b => {
    if (b.popped) {
      b.timer -= dt;
      if (b.timer <= 0) { b.popped = false; b.group.visible = true; b.y = -view.h / 2 - 2; b.baseX = rand(-1, 1); }
      return;
    }
    b.y += b.speed * dt;
    if (b.y > view.h / 2 + 2.5) { b.y = -view.h / 2 - 2; b.baseX = rand(-1, 1); }
    b.group.position.set(b.baseX * view.w * .46 + Math.sin(t * .8 + b.phase) * .25, b.y, b.z);
    b.group.rotation.z = Math.sin(t * 1.1 + b.phase) * .09;
    b.group.scale.setScalar(b.sc * Math.min(1, Math.max(.6, view.w / 11)));
  });
  gift.position.set(0, -view.h / 2 + 1.1, 1);
  gift.scale.setScalar(Math.min(1, view.w / 7));
  gift.rotation.y = Math.sin(t * .7) * .5;
}

/* fireworks world */
function setupFire() { makeStars(worlds.fire, 500, .14); }
function launch(x, y) {
  if (!GL) return;
  const w = worlds.fire;
  const rocket = new THREE.Mesh(new THREE.SphereGeometry(.08, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe9b0 }));
  rocket.position.set(x ?? rand(-1, 1) * view.w * .4, -view.h / 2, 0);
  w.add(rocket);
  const tx = rocket.position.x + rand(-.6, .6), ty = y ?? rand(-.05, .38) * view.h;
  anime({
    targets: rocket.position, x: tx, y: ty, duration: rand(650, 950), easing: 'easeOutQuad',
    complete: () => {
      w.remove(rocket); rocket.geometry.dispose(); rocket.material.dispose();
      const h = rand(0, 360);
      const pal = [`hsl(${h},100%,60%)`, `hsl(${(h + 30) % 360},100%,65%)`, '#ffffff'];
      burst(w, new THREE.Vector3(tx, ty, 0), { n: 170, speed: 5.5, size: .26, grav: 2.2, drag: 1.1, max: 2.2, palette: pal });
    }
  });
}
let fireTimer = null;

/* picking */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function onPointerDown(e) {
  if (!GL || e.target.closest('button,input,textarea,nav,.chat')) return;
  if (cur === 3) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false).find(h => h.object.parent.visible !== false);
    if (!hit) return;
    if (hit.object.userData.balloon) {
      const b = hit.object.userData.balloon;
      if (b.popped) return;
      const pos = new THREE.Vector3(); hit.object.getWorldPosition(pos);
      burst(worlds.balloons, pos, { n: 60, speed: 3.2, size: .2, grav: 2.5, max: 1.2, palette: [new THREE.Color(b.color).getStyle(), '#ffffff'] });
      b.popped = true; b.timer = 1.6; b.group.visible = false;
      popped++; $('#popCount').textContent = popped;
    } else if (hit.object.userData.gift) {
      toggleGift();
    }
  } else if (cur === 8) {
    launch((e.clientX / innerWidth - .5) * view.w, -(e.clientY / innerHeight - .5) * view.h);
  }
}
function toggleGift() {
  giftOpen = !giftOpen;
  anime({ targets: lidPivot.rotation, x: giftOpen ? -1.75 : 0, duration: 700, easing: giftOpen ? 'easeOutBack' : 'easeInOutQuad' });
  if (giftOpen) {
    const p = new THREE.Vector3(); gift.getWorldPosition(p); p.y += 1.6;
    burst(worlds.balloons, p, { n: 160, speed: 5, size: .24, grav: 3, max: 2 });
    anime({ targets: '#giftMsg', opacity: [0, 1], translateY: [20, 0], duration: 600, easing: 'easeOutQuad' });
  } else {
    anime({ targets: '#giftMsg', opacity: 0, duration: 300, easing: 'linear' });
  }
}

/* loop */
let last = performance.now(), elapsed = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min((now - last) / 1000, .05); last = now; elapsed += dt;
  if (!GL) return;
  camera.position.x += (pointer.x * .8 - camera.position.x) * .05;
  camera.position.y += (pointer.y * .5 - camera.position.y) * .05;
  camera.lookAt(0, 0, 0);
  if (activeWorld === worlds.flower) updateFlower(dt, elapsed);
  else if (activeWorld === worlds.balloons) updateBalloons(dt, elapsed);
  else if (activeWorld === worlds.fire) stars.forEach((s, i) => { s.rotation.z += dt * .01; });
  stars.forEach((s, i) => { s.material.opacity = .65 + Math.sin(elapsed * 1.5 + i) * .3; });
  updateBursts(dt);
  if (activeWorld) renderer.render(activeWorld, camera);
}

if (GL) {
  dotTex = dotTexture();
  flower.group = new THREE.Group();
  worlds.flower.add(flower.group);
  setupBalloons();
  setupFire();
  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(tick);
} else {
  $('#gl').style.display = 'none';
}
window.addEventListener('pointermove', e => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = -(e.clientY / innerHeight * 2 - 1); });
window.addEventListener('pointerdown', onPointerDown);

/* ───────────── 2 · SVG garden ───────────── */
const half = $('#half');
const gG = { stems: E('g', {}, half), leaves: E('g', {}, half), buds: E('g', {}, half), flowers: E('g', {}, half) };

function buildGarden() {
  const defs = [
    { d: 'M320,636 C300,600 262,580 175,554 C110,534 70,500 50,440 C38,408 34,385 34,378', f: { s: 1.0, r: -5 }, leaves: [.25, .45, .62, .8], buds: [.38, .7] },
    { d: 'M320,636 C300,596 250,566 170,540 C112,520 100,470 100,410 C100,340 118,240 168,176', f: { s: .9, r: 20 }, leaves: [.3, .5, .68, .84], buds: [.42, .6] },
    { d: 'M320,636 C306,610 285,590 252,562 C220,536 214,484 222,424 C228,372 244,322 262,266', f: { s: .7, r: 10 }, leaves: [.35, .55, .75], buds: [.5] },
    { d: 'M320,636 C318,590 300,560 280,520 C262,486 262,440 272,396', f: null, leaves: [.4, .7], buds: [.95] }
  ];
  const deg = r => r * 180 / Math.PI;
  defs.forEach(def => {
    const path = E('path', { d: def.d, class: 'stem' }, gG.stems);
    const L = path.getTotalLength();
    const at = f => {
      const p0 = path.getPointAtLength(L * f), p1 = path.getPointAtLength(Math.min(L, L * f + 1));
      return { x: p0.x, y: p0.y, a: Math.atan2(p1.y - p0.y, p1.x - p0.x) };
    };
    def.leaves.forEach((f, i) => {
      const P = at(f), side = i % 2 ? 1 : -1, len = 28 + rand(0, 16);
      const g = E('g', { transform: `translate(${P.x},${P.y}) rotate(${deg(P.a) + side * 55})` }, gG.leaves);
      E('path', { class: 'leaf', fill: '#64C1BB', d: `M0,0 C${len * .3},${-len * .45} ${len * .75},${-len * .35} ${len},0 C${len * .75},${len * .35} ${len * .3},${len * .45} 0,0Z` }, g);
    });
    def.buds.forEach((f, i) => {
      const P = at(f), side = i % 2 ? -1 : 1, ang = P.a + side * 1.05, len = 38;
      const ex = P.x + Math.cos(ang) * len, ey = P.y + Math.sin(ang) * len;
      const cx = P.x + Math.cos(P.a) * 14 + Math.cos(ang) * 10, cy = P.y + Math.sin(P.a) * 14 + Math.sin(ang) * 10;
      E('path', { d: `M${P.x},${P.y} Q${cx},${cy} ${ex},${ey}`, class: 'stem thin' }, gG.stems);
      const g = E('g', { transform: `translate(${ex},${ey}) rotate(${deg(ang)})` }, gG.buds);
      const b = E('g', { class: 'bud' }, g);
      E('ellipse', { cx: 9, cy: 0, rx: 10, ry: 6.5, fill: '#fcd8c5' }, b);
      E('path', { d: 'M0,0 C4,-8 10,-8 14,-3 C8,-5 4,-3 0,0Z M0,0 C4,8 10,8 14,3 C8,5 4,3 0,0Z', fill: '#21A5AF' }, b);
    });
    if (def.f) {
      const P = at(1), s = def.f.s;
      const g = E('g', { transform: `translate(${P.x},${P.y}) rotate(${def.f.r})` }, gG.flowers);
      const sway = E('g', { class: 'sway' }, g);
      const bl = E('g', { class: 'bloom' }, sway);
      for (let i = 0; i < 9; i++) E('path', { fill: '#f7a998', transform: `rotate(${i * 40})`, d: `M0,0 C${-9 * s},${-14 * s} ${-7 * s},${-42 * s} 0,${-48 * s} C${7 * s},${-42 * s} ${9 * s},${-14 * s} 0,0Z` }, bl);
      for (let i = 0; i < 9; i++) E('path', { fill: '#fcd8c5', transform: `rotate(${i * 40 + 20})`, d: `M0,0 C${-7 * s},${-10 * s} ${-5 * s},${-30 * s} 0,${-34 * s} C${5 * s},${-30 * s} ${7 * s},${-10 * s} 0,0Z` }, bl);
      E('circle', { r: 8 * s, fill: '#f3ce7f' }, bl);
      for (let i = 0; i < 7; i++) E('circle', { cx: Math.cos(i) * 4 * s, cy: Math.sin(i) * 4 * s, r: 1.3 * s, fill: '#d9a441' }, bl);
    }
  });
  for (let i = 0; i < 34; i++) {
    const r = rand(1, 3);
    E('circle', { class: 'gdot', cx: rand(6, 318), cy: rand(30, 620), r, fill: '#fff' }, $('#gdots'));
  }
}
function playGarden() {
  const stems = $$('#half .stem'), leaves = $$('#half .leaf'), buds = $$('#half .bud'), blooms = $$('#half .bloom'), sways = $$('#half .sway'), dots = $$('.gdot');
  stems.forEach(s => { const L = s.getTotalLength(); s.style.strokeDasharray = L; s.style.strokeDashoffset = L; });
  anime.set([leaves, buds, blooms], { scale: 0 });
  anime.set(sways, { rotate: 0 });
  anime.set(dots, { opacity: 0 });
  track(anime({ targets: stems, strokeDashoffset: el => [el.getTotalLength(), 0], duration: 2200, delay: anime.stagger(260), easing: 'easeInOutSine' }));
  track(anime({ targets: leaves, scale: [0, 1], delay: anime.stagger(90, { start: 1100 }), duration: 900, easing: 'easeOutBack' }));
  track(anime({ targets: buds, scale: [0, 1], delay: anime.stagger(140, { start: 1700 }), duration: 900, easing: 'easeOutBack' }));
  track(anime({ targets: blooms, scale: [0, 1], rotate: [-120, 0], delay: anime.stagger(480, { start: 1900 }), duration: 1900, easing: 'easeOutElastic(1,.7)' }));
  track(anime({ targets: dots, opacity: () => rand(.25, .9), scale: [0, 1], delay: anime.stagger(60, { start: 800 }), duration: 1400, easing: 'easeOutExpo' }));
  track(anime({ targets: sways, rotate: [-4, 4], delay: anime.stagger(300, { start: 4200 }), duration: 3000, direction: 'alternate', loop: true, easing: 'easeInOutSine' }));
}

/* ───────────── 3 · Cake ───────────── */
let lit = true;
(function buildCandles() {
  const box = $('#candles');
  for (let i = 0; i < 5; i++) {
    const c = document.createElement('div'); c.className = 'candle';
    c.innerHTML = '<i class="flame"></i>'; box.appendChild(c);
  }
})();
function flicker() {
  $$('.flame').forEach(f => track(anime({
    targets: f, scaleY: [.85, 1.25], scaleX: [1.1, .85], translateX: [-1, 1.5],
    duration: rand(220, 420), direction: 'alternate', loop: true, easing: 'easeInOutSine'
  })));
}
function enterCake() {
  lit = true;
  $('#blow').textContent = 'Blow out the candles 🌬️';
  $('#cakeNote').textContent = 'Close your eyes and think of something wonderful…';
  anime.set('.flame', { scale: 0 });
  anime.set(['.t1', '.t2', '.t3', '.plate'], { translateY: -700, opacity: 0 });
  anime.set('.candle', { translateY: -140, opacity: 0 });
  anime.set(['.cakehead', '.cakenote', '#blow'], { opacity: 0 });
  const tl = track(anime.timeline({ easing: 'easeOutBounce' }));
  tl.add({ targets: '.plate', translateY: 0, opacity: 1, duration: 800 })
    .add({ targets: '.t1', translateY: 0, opacity: 1, duration: 900 }, 250)
    .add({ targets: '.t2', translateY: 0, opacity: 1, duration: 900 }, 600)
    .add({ targets: '.t3', translateY: 0, opacity: 1, duration: 900 }, 950)
    .add({ targets: '.candle', translateY: 0, opacity: 1, delay: anime.stagger(90), duration: 700, easing: 'easeOutBack' }, 1700)
    .add({ targets: '.flame', scale: [0, 1], delay: anime.stagger(120), duration: 500, easing: 'easeOutBack', complete: flicker }, 2300)
    .add({ targets: ['.cakehead', '.cakenote', '#blow'], opacity: 1, translateY: [16, 0], delay: anime.stagger(150), duration: 700, easing: 'easeOutQuad' }, 2200);
}
$('#blow').addEventListener('click', () => {
  const r = $('#cake').getBoundingClientRect();
  if (lit) {
    lit = false;
    $$('.candle').forEach((c, i) => {
      const s = document.createElement('i'); s.className = 'smoke'; c.appendChild(s);
      anime({ targets: s, translateY: -70, translateX: rand(-14, 14), scale: [1, 3], opacity: [.6, 0], delay: i * 80, duration: 1400, easing: 'easeOutQuad', complete: () => s.remove() });
    });
    anime({ targets: '.flame', scale: 0, delay: anime.stagger(80), duration: 300, easing: 'easeInQuad' });
    setTimeout(() => confetti(r.left + r.width / 2, r.top + 20, 90, 1.2), 500);
    $('#cakeNote').textContent = 'Wish sent ✨ — it’s on its way.';
    $('#blow').textContent = 'Light them again 🔥';
  } else {
    lit = true;
    anime({ targets: '.flame', scale: 1, delay: anime.stagger(100), duration: 400, easing: 'easeOutBack' });
    $('#cakeNote').textContent = 'Close your eyes and think of something wonderful…';
    $('#blow').textContent = 'Blow out the candles 🌬️';
  }
});

/* ───────────── 5 · Chat ───────────── */
const msgs = $('#msgs'), chipsEl = $('#chips'), msgIn = $('#msgIn');
const groups = [
  { say: n => [`Happy Birthday, ${n}! 🎂🎉`, 'So… what are your plans for today?'], chips: ['Party with friends 🎈', 'Just chilling 🛋️', 'Cake. Only cake. 🍰'] },
  { say: () => ['Ooh, that sounds perfect! 😍', 'Promise me there will be cake. Lots of cake.'], chips: ['Promise! 🤞', 'Already eaten some 😅'] },
  { say: n => [`Okay okay, ${n}, you’ve been wished for properly. 💛`, 'Go enjoy your day, you legend!'], chips: ['Thank you! 💖'] },
  { say: () => ['Bye for now! ✨'], chips: [] }
];
let gi = 0, chatBusy = false, chatStarted = false;
const time = () => { const d = new Date(); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
function addMsg(text, me) {
  const m = document.createElement('div');
  m.className = 'message' + (me ? ' me' : '');
  m.appendChild(document.createTextNode(text));
  const s = document.createElement('small'); s.textContent = time(); m.appendChild(s);
  msgs.appendChild(m);
  msgs.scrollTop = msgs.scrollHeight;
  anime({ targets: m, scale: [0, 1], duration: 500, easing: 'easeOutElastic(1,.7)' });
}
function typing() {
  const t = document.createElement('div'); t.className = 'message typing'; t.innerHTML = '<i></i><i></i><i></i>';
  msgs.appendChild(t); msgs.scrollTop = msgs.scrollHeight; return t;
}
function setChips(list) {
  chipsEl.innerHTML = '';
  list.forEach(txt => {
    const b = document.createElement('button'); b.textContent = txt;
    b.addEventListener('click', () => userSend(txt)); chipsEl.appendChild(b);
  });
}
function botSay(lines, done) {
  chatBusy = true; setChips([]);
  let i = 0;
  const next = () => {
    if (i >= lines.length) { chatBusy = false; done && done(); return; }
    const t = typing();
    setTimeout(() => { t.remove(); addMsg(lines[i++], false); setTimeout(next, 350); }, 900 + Math.random() * 600);
  };
  next();
}
function nextGroup() {
  const g = groups[gi];
  if (!g) { botSay(['💛'], null); return; }
  gi++;
  botSay(g.say(name), () => setChips(g.chips));
}
function userSend(text) {
  text = (text || '').trim();
  if (!text || chatBusy) return;
  addMsg(text, true); msgIn.value = ''; setChips([]);
  setTimeout(nextGroup, 500);
}
$('#msgSend').addEventListener('click', () => userSend(msgIn.value));
msgIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); userSend(msgIn.value); } });
function enterChat() {
  if (chatStarted) return;
  chatStarted = true;
  setTimeout(nextGroup, 700);
}

/* ───────────── 6 · Party rabbits ───────────── */
function rabbit(c) {
  return `<g class="lean"><g class="breathe">
    <ellipse cx="-4" cy="-48" rx="52" ry="62" fill="${c.body}"/>
    <ellipse cx="-2" cy="-40" rx="30" ry="40" fill="${c.belly}" opacity=".75"/>
    <ellipse cx="-40" cy="-4" rx="24" ry="13" fill="${c.body}"/>
    <ellipse cx="22" cy="-4" rx="24" ry="13" fill="${c.body}"/>
    <g class="ear ear1"><ellipse cx="-16" cy="-198" rx="12" ry="42" fill="${c.body}" transform="rotate(-8 -16 -198)"/><ellipse cx="-16" cy="-196" rx="6" ry="30" fill="${c.ear}" transform="rotate(-8 -16 -196)"/></g>
    <g class="ear ear2"><ellipse cx="18" cy="-194" rx="12" ry="40" fill="${c.body}" transform="rotate(14 18 -194)"/><ellipse cx="18" cy="-192" rx="6" ry="28" fill="${c.ear}" transform="rotate(14 18 -192)"/></g>
    <circle cx="0" cy="-142" r="42" fill="${c.body}"/>
    <circle cx="-14" cy="-148" r="4.5" fill="#2a2230"/><circle cx="16" cy="-148" r="4.5" fill="#2a2230"/>
    <circle cx="-12.6" cy="-149.6" r="1.4" fill="#fff"/><circle cx="17.4" cy="-149.6" r="1.4" fill="#fff"/>
    <ellipse cx="-26" cy="-132" rx="7" ry="4.5" fill="#ff9db3" opacity=".65"/><ellipse cx="28" cy="-132" rx="7" ry="4.5" fill="#ff9db3" opacity=".65"/>
    <path d="M-4,-136 L4,-136 L0,-130Z" fill="#e8708f"/>
    <path d="M0,-130 Q-6,-122 -11,-127 M0,-130 Q6,-122 11,-127" fill="none" stroke="#2a2230" stroke-width="2" stroke-linecap="round"/>
    <path d="M26,-92 Q58,-94 86,-104" fill="none" stroke="${c.body}" stroke-width="17" stroke-linecap="round"/>
    <g transform="translate(94,-108)"><g class="glass">
      <path d="M-11,-15 L11,-15 L8,14 L-8,14Z" fill="rgba(200,230,255,.35)" stroke="#e8f4ff" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M-9,-6 L9,-6 L8,14 L-8,14Z" fill="#ff7aa8"/>
      <circle cx="5" cy="-15" r="4" fill="#ffd36e"/>
    </g></g>
  </g></g>`;
}
function buildParty() {
  const city = $('#city');
  [[28, 40, 6, 4], [572, 40, 6, 4]].forEach(([x0, y0, cols, rows]) => {
    E('rect', { x: x0, y: y0, width: 200, height: 190, fill: '#3b4558' }, city);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++)
      E('rect', { x: x0 + 14 + c * 30, y: y0 + 54 + r * 32, width: 18, height: 22, fill: Math.random() > .4 ? '#ffc836' : '#2e394c' }, city);
  });
  const wire = $('#wire'), L = wire.getTotalLength(), bulbs = $('#bulbs');
  for (let i = 0; i <= 17; i++) {
    const p = wire.getPointAtLength(L * i / 17);
    E('circle', { class: 'bulb', cx: p.x, cy: p.y + 7, r: 6, fill: ['#ffd36e', '#ff7aa8', '#64C1BB', '#ffffff'][i % 4] }, bulbs);
  }
  const sb = $('#sbal');
  [[60, 330, '#ff5c8a'], [118, 360, '#ffd36e'], [742, 340, '#64C1BB']].forEach(([x, y, c]) => {
    const g = E('g', { transform: `translate(${x},${y})` }, sb);
    const inner = E('g', { class: 'sbob' }, g);
    E('line', { x1: 0, y1: 28, x2: 0, y2: 100, stroke: 'rgba(255,255,255,.5)' }, inner);
    E('ellipse', { cx: 0, cy: 0, rx: 22, ry: 28, fill: c }, inner);
    E('ellipse', { cx: -7, cy: -9, rx: 5, ry: 8, fill: 'rgba(255,255,255,.35)' }, inner);
  });
  $('#r1').innerHTML = rabbit({ body: '#f4efe8', belly: '#fffaf2', ear: '#f6b8c4' });
  $('#r2').innerHTML = rabbit({ body: '#d6bfae', belly: '#ecd9c9', ear: '#e9a7b4' });
}
function fitParty() {
  const narrow = innerWidth < 640 && innerHeight > innerWidth;
  $('#party').setAttribute('viewBox', narrow ? '110 0 580 520' : '0 0 800 520');
}
window.addEventListener('resize', fitParty);
fitParty();
let cheering = false;
function enterParty() {
  anime.set('.lean', { translateX: 0, rotate: 0 });
  track(anime({ targets: '.breathe', translateY: [0, -4], duration: 1800, direction: 'alternate', loop: true, easing: 'easeInOutSine', delay: anime.stagger(400) }));
  track(anime({ targets: '.ear1', rotate: [0, -10, 0, -6, 0], duration: 900, loop: true, delay: 2400, endDelay: 2000, easing: 'easeInOutSine' }));
  track(anime({ targets: '.ear2', rotate: [0, 9, 0], duration: 800, loop: true, delay: 1500, endDelay: 3000, easing: 'easeInOutSine' }));
  track(anime({ targets: '.bulb', opacity: [.35, 1], duration: 900, direction: 'alternate', loop: true, delay: anime.stagger(140), easing: 'easeInOutSine' }));
  track(anime({ targets: '.sbob', translateY: [0, -12], duration: 2200, direction: 'alternate', loop: true, delay: anime.stagger(500), easing: 'easeInOutSine' }));
  track(anime({ targets: '#cupFlame', scaleY: [.8, 1.25], duration: 260, direction: 'alternate', loop: true, easing: 'easeInOutSine' }));
}
$('#cheers').addEventListener('click', () => {
  if (cheering) return; cheering = true;
  const svg = $('#party'), pt = svg.createSVGPoint(); pt.x = 400; pt.y = 296;
  const sp = pt.matrixTransform(svg.getScreenCTM());
  anime.timeline({ easing: 'easeInOutSine' })
    .add({ targets: '.lean', translateX: 44, rotate: 7, duration: 650 })
    .add({ targets: '.glass', rotate: 14, duration: 150, complete: () => {
      confetti(sp.x, sp.y, 55, .8);
      const c = document.createElement('div');
      c.textContent = 'CLINK! ✨'; c.style.cssText = `position:fixed;left:${sp.x}px;top:${sp.y - 30}px;transform:translateX(-50%);font:600 1.3rem var(--font);color:#ffe9a8;z-index:31;pointer-events:none`;
      document.body.appendChild(c);
      anime({ targets: c, translateY: -34, opacity: [1, 0], duration: 1200, easing: 'easeOutQuad', complete: () => c.remove() });
    } })
    .add({ targets: '.glass', rotate: 0, duration: 200 })
    .add({ targets: '.lean', translateX: 0, rotate: 0, duration: 700, delay: 500, complete: () => { cheering = false; } });
});


/* ───────────── 7 · Memories gallery ───────────── */
const PHOTOS = 13;
const gal = $('#gal');
let gIdx = 0, galTimer = null;
const pols = [];
for (let i = 1; i <= PHOTOS; i++) {
  const d = document.createElement('div'); d.className = 'pol';
  d.innerHTML = `<img src="img/photo${String(i).padStart(2, '0')}.jpg" alt="Memory ${i}" loading="eager"><span>${['♡', '✨', '🌸', '💛'][i % 4]}</span>`;
  d.addEventListener('click', () => { gIdx = i - 1; layoutGal(true); restartGal(); });
  gal.appendChild(d); pols.push(d);
}
function layoutGal(animate) {
  const pw = (pols[0] && pols[0].offsetWidth) || 190, step = Math.min(innerWidth * .26, pw * .8);
  pols.forEach((p, i) => {
    let d = ((i - gIdx) % PHOTOS + PHOTOS) % PHOTOS;
    if (d > PHOTOS / 2) d -= PHOTOS;
    const a = Math.abs(d);
    const props = { translateX: d * step, scale: d === 0 ? 1 : Math.max(.55, .8 - .08 * (a - 1)), rotate: d * 7, opacity: a <= 2 ? (d === 0 ? 1 : .85) : 0 };
    p.style.zIndex = 20 - a;
    p.style.pointerEvents = a <= 2 ? 'auto' : 'none';
    if (animate) anime({ targets: p, ...props, duration: 750, easing: 'easeOutCubic' });
    else anime.set(p, props);
  });
}
function restartGal() { clearInterval(galTimer); galTimer = setInterval(() => { gIdx = (gIdx + 1) % PHOTOS; layoutGal(true); }, 3200); }
window.addEventListener('resize', () => layoutGal(false));
layoutGal(false);

/* ───────────── 8 · Letter ───────────── */
function enterLetter() {
  const L = $('#letter'); L.scrollTop = 0;
  anime.set('#letter > *', { opacity: 0 });
  anime({ targets: '#letter > *', opacity: [0, 1], translateY: [16, 0], delay: anime.stagger(380, { start: 300 }), duration: 800, easing: 'easeOutQuad' });
  setTimeout(() => { if (cur === 7) { const r = L.getBoundingClientRect(); confetti(r.left + r.width / 2, r.top + 30, 70, 1.2); } }, 1000);
}

/* ───────────── scene manager ───────────── */
const scenes = $$('.scene'), bgs = $$('.bgl');
const cfg = [
  { world: 'flower', enter() {
      anime.set('#hbd .ch', { opacity: 0 });
      anime({ targets: '#hbd .ch', translateY: [70, 0], rotate: () => [rand(-25, 25), 0], opacity: [0, 1], delay: anime.stagger(55, { start: 200 }), duration: 1100, easing: 'easeOutElastic(1,.6)' });
      anime({ targets: ['.heroname', '#regrow', '.hint'], opacity: [0, 1], translateY: [20, 0], delay: anime.stagger(200, { start: 1100 }), duration: 800, easing: 'easeOutQuad' });
      growFlower();
    } },
  { enter() { playGarden(); anime({ targets: ['.gtitle', '.gsub'], opacity: [0, 1], translateY: [-14, 0], delay: anime.stagger(200), duration: 900, easing: 'easeOutQuad' }); } },
  { enter: enterCake },
  { world: 'balloons', enter() {
      if (giftOpen) { giftOpen = false; lidPivot.rotation.x = 0; $('#giftMsg').style.opacity = 0; }
      anime({ targets: ['.bt', '.bs'], opacity: [0, 1], translateY: [-16, 0], delay: anime.stagger(150), duration: 800, easing: 'easeOutQuad' });
    } },
  { enter() { enterChat(); anime({ targets: '.chat', opacity: [0, 1], translateY: [30, 0], duration: 700, easing: 'easeOutQuad' }); } },
  { enter() { enterParty(); } },
  { enter() {
      anime({ targets: ['.memt', '.mems'], opacity: [0, 1], translateY: [-14, 0], delay: anime.stagger(150), duration: 800, easing: 'easeOutQuad' });
      layoutGal(false);
      restartGal();
    }, leave() { clearInterval(galTimer); } },
  { enter: enterLetter },
  { world: 'fire', enter() {
      anime({ targets: ['.finphoto', '.fin', '.finname', '.finsub', '.row'], opacity: [0, 1], translateY: [24, 0], delay: anime.stagger(180, { start: 200 }), duration: 900, easing: 'easeOutQuad' });
      [0, 400, 800].forEach(d => setTimeout(() => cur === 8 && launch(), d));
      fireTimer = setInterval(() => launch(), 1100);
    }, leave() { clearInterval(fireTimer); } }
];
let cur = -1, busy = false;
const dotsEl = $('#dots');
scenes.forEach((s, i) => {
  const b = document.createElement('button');
  b.setAttribute('aria-label', 'Scene ' + (i + 1) + ': ' + s.dataset.title);
  b.addEventListener('click', () => go(i));
  dotsEl.appendChild(b);
});
function go(n) {
  if (n < 0 || n >= scenes.length || n === cur || busy) return;
  busy = true;
  const prev = cur, dir = n > prev ? 1 : -1;
  cur = n;
  killLive();
  if (prev >= 0) {
    cfg[prev].leave && cfg[prev].leave();
    const out = scenes[prev];
    anime({ targets: out, opacity: 0, translateY: -30 * dir, duration: 400, easing: 'easeInQuad', complete: () => out.classList.remove('active') });
  }
  bgs.forEach((b, i) => b.classList.toggle('on', i === n));
  const w = cfg[n].world;
  canvas.classList.toggle('on', !!w && GL);
  setTimeout(() => {
    activeWorld = GL && w ? worlds[w] : null;
    scenes.forEach((s, i) => { if (i !== n) s.classList.remove('active'); });
    const inn = scenes[n];
    inn.classList.add('active');
    anime.set(inn, { opacity: 0, translateY: 30 * dir });
    anime({ targets: inn, opacity: 1, translateY: 0, duration: 600, easing: 'easeOutQuad' });
    cfg[n].enter();
    busy = false;
  }, prev >= 0 ? 400 : 0);
  $$('#dots button').forEach((b, i) => b.classList.toggle('on', i === n));
  $('#prev').disabled = n === 0; $('#next').disabled = n === scenes.length - 1;
  $('#label').textContent = (n + 1) + ' / ' + scenes.length + ' · ' + scenes[n].dataset.title;
}
$('#prev').addEventListener('click', () => go(cur - 1));
$('#next').addEventListener('click', () => go(cur + 1));
$('#regrow').addEventListener('click', () => { killLive(); growFlower(); });
$('#launch').addEventListener('click', () => { for (let i = 0; i < 4; i++) setTimeout(() => launch(), i * 220); });
$('#replay').addEventListener('click', () => go(0));

window.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(cur + 1); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
});
let wheelLock = 0;
window.addEventListener('wheel', e => {
  if (e.target.closest && e.target.closest('.messages,.letter')) return;
  const now = Date.now();
  if (now < wheelLock || Math.abs(e.deltaY) < 20) return;
  wheelLock = now + 1000;
  go(cur + (e.deltaY > 0 ? 1 : -1));
}, { passive: true });
let tx = 0, ty = 0, tOk = true;
window.addEventListener('touchstart', e => { tOk = !e.target.closest('.messages,.letter,textarea,input'); tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
window.addEventListener('touchend', e => {
  if (!tOk) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
  const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
  if (Math.abs(d) > 70) go(cur + (d < 0 ? 1 : -1));
}, { passive: true });

/* ───────────── background music ───────────── */
const bgm = $('#bgm'), muteBtn = $('#mute');
let musicOn = true;
bgm.volume = .6;
function startMusic() { return bgm.play(); }
muteBtn.addEventListener('click', e => {
  e.stopPropagation();
  musicOn = !musicOn;
  muteBtn.textContent = musicOn ? '🔊' : '🔇';
  muteBtn.classList.toggle('off', !musicOn);
  if (musicOn) bgm.play().catch(() => {}); else bgm.pause();
});
muteBtn.addEventListener('pointerdown', e => e.stopPropagation());

buildGarden();
buildParty();
setName('Samiksha');
/* Autoplay: try to play at once. Browsers only allow sound after a touch/click,
   so if it is blocked, show a "tap to begin" screen and start everything on that tap. */
const gate = $('#gate');
let begun = false;
function begin() {
  if (begun) return; begun = true;
  gate.classList.add('gone');
  setTimeout(() => gate.remove(), 600);
  go(0);
}
const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
/* Mobile browsers (iOS Safari especially) only unlock sound from a real tap: touchend / click,
   not pointerdown. Retry on every such tap until the audio is actually playing. */
function unlockAudio() {
  if (!musicOn || !bgm.paused) return;
  const p = bgm.play();
  if (p && p.catch) p.catch(() => {});
}
['touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, unlockAudio, true));
function showGate() {
  gate.classList.add('show');
  const tap = e => {
    gate.removeEventListener('click', tap); gate.removeEventListener('touchend', tap);
    if (musicOn) { bgm.muted = false; const p = bgm.play(); if (p && p.catch) p.catch(() => {}); }
    begin();
  };
  gate.addEventListener('click', tap);
  gate.addEventListener('touchend', tap);
  window.addEventListener('keydown', tap, { once: true });
}
Promise.race([fontsReady, new Promise(r => setTimeout(r, 1500))]).then(() => {
  let attempt;
  try { attempt = bgm.play(); } catch (e) { attempt = null; }
  if (attempt && attempt.then) attempt.then(begin).catch(showGate);
  else showGate();
});
})();
