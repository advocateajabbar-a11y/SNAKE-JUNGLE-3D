/* JUNGLE SNAKE 3D — Three.js (r149 UMD build, bundled in /lib) */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const css = h => '#' + h.toString(16).padStart(6, '0');
const rand = (a, b) => a + Math.random() * (b - a);
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const store = {
  get(k, d) { try { const v = localStorage.getItem('jungleSnake3D.' + k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('jungleSnake3D.' + k, v); } catch (e) {} }
};

/* ---------- constants ---------- */
const LIMIT = 230;          // soft world radius (no walls: snakes are steered back by dense jungle)
const WATER_Y = -1.4;
const PLAYER_SPEED = 11;
const MAX_LEN = 260;
const isMobile = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600;

/* ---------- renderer / scene ---------- */
const canvas = $('game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
} catch (e) {
  $('loadText').textContent = 'WebGL is not available in this browser. Please try a current Chrome, Edge, Firefox or Safari.';
  return;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const FOG = 0xd3e6d2;
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 70, 240);
const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 1500);

scene.add(new THREE.HemisphereLight(0xdcefff, 0x4c6a2c, 0.9));
const sun = new THREE.DirectionalLight(0xfff0cc, 1.15);
sun.castShadow = true;
sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 220 });
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

/* ---------- terrain height / rivers ---------- */
const rivA = x => 70 + 38 * Math.sin(x * 0.013) + 14 * Math.sin(x * 0.04 + 1);
const rivB = x => -125 + 30 * Math.sin(x * 0.011 + 2) + 10 * Math.sin(x * 0.05);
const riverDist = (x, z) => Math.min(Math.abs(z - rivA(x)), Math.abs(z - rivB(x)));
function hgt(x, z) {
  let h = Math.sin(x * 0.021) * Math.cos(z * 0.017) * 3.2 + Math.sin(x * 0.05 + z * 0.037) * 1.3 + Math.cos(z * 0.083 - x * 0.02) * 0.7;
  const t = 1 - clamp(riverDist(x, z) / 18, 0, 1);
  if (t > 0) h = lerp(h, -3.4, smooth(t));
  return h;
}

/* ---------- procedural textures ---------- */
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (rep) t.repeat.set(rep, rep); t.anisotropy = 4; return t;
}
function skinTex(hex) {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = css(hex); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.5;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 8 + (y % 2) * 4, y * 8, 5, 0, Math.PI); g.stroke(); }
    for (let i = 0; i < 160; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.08)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
}

/* ---------- world ---------- */
const rnd = mulberry(20240611);
const G = { sphere: new THREE.SphereGeometry(1, 14, 10), sphereHi: new THREE.SphereGeometry(1, 22, 16) };
function inst(geo, mat, items, fn, cast) {
  const m = new THREE.InstancedMesh(geo, mat, items.length), d = new THREE.Object3D(), c = new THREE.Color();
  items.forEach((it, i) => { d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); fn(it, d, c, i); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c); });
  m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
  m.castShadow = !!cast; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m;
}
const pick = a => a[Math.floor(rnd() * a.length)];

function buildWorld() {
  // sky dome, sun disc, clouds
  const skyTex = canvasTex(8, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2f78bd'); gr.addColorStop(.35, '#7db8e6'); gr.addColorStop(.5, '#d6ead6'); gr.addColorStop(1, '#d6ead6');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  skyTex.wrapS = skyTex.wrapT = THREE.ClampToEdgeWrapping;
  world.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(world.sky);
  world.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(22, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff3b8, fog: false }));
  scene.add(world.sunDisc);
  const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .93, fog: false });
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group(), a = rnd() * 6.283, r = 150 + rnd() * 450;
    for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(G.sphere, cm); s.scale.set(26 + rnd() * 22, 9 + rnd() * 5, 18 + rnd() * 10); s.position.set(k * 22 - 33, rnd() * 5, rnd() * 10); g.add(s); }
    g.position.set(Math.cos(a) * r, 115 + rnd() * 60, Math.sin(a) * r); g.rotation.y = rnd() * 3; scene.add(g);
  }

  // terrain
  const detail = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 150 + Math.random() * 105 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 2 + Math.random() * 5); }
  }, 120);
  const geo = new THREE.PlaneGeometry(760, 760, 190, 190); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), c = new THREE.Color(), c2 = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = hgt(x, z); pos.setY(i, h);
    const n = Math.sin(x * .13) * Math.cos(z * .11) + Math.sin(x * .31 + z * .27) * .5;
    if (h < WATER_Y + .5) c.setHex(0xb59f66);
    else if (h < WATER_Y + 1.4) c.setHex(0x8b7a45).lerp(c2.setHex(0x5f8a35), smooth((h - WATER_Y - .5) / .9));
    else { c.setHex(0x3f8a2e).lerp(c2.setHex(0x78b043), clamp(.5 + n * .3 + h * .06, 0, 1)); if (n > 1) c.lerp(c2.setHex(0x7a5a38), .4); if (n < -1.05) c.lerp(c2.setHex(0x2d6a26), .5); }
    cols.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, roughness: 1 }));
  terrain.receiveShadow = true; scene.add(terrain);

  // water
  const wt = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#9fd0c8'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 4, x + 22, y); g.stroke(); }
  }, 90);
  world.water = new THREE.Mesh(new THREE.PlaneGeometry(760, 760), new THREE.MeshStandardMaterial({ color: 0x2f8a80, map: wt, transparent: true, opacity: .84, roughness: .2, metalness: .1 }));
  world.water.rotation.x = -Math.PI / 2; world.water.position.y = WATER_Y; world.water.receiveShadow = true; scene.add(world.water);

  // trees
  const N_TREES = isMobile ? 230 : 330, trees = [];
  for (let t = 0; trees.length < N_TREES && t < 8000; t++) {
    const r = rnd() < .3 ? 195 + rnd() * 110 : Math.sqrt(rnd()) * 230, a = rnd() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (r < 16 || riverDist(x, z) < 13) continue;
    trees.push({ x, z, y: hgt(x, z), s: .8 + rnd() * .7, h: 4.5 + rnd() * 5 });
  }
  const trunkGeo = new THREE.CylinderGeometry(.28, .5, 1, 7).translate(0, .5, 0);
  inst(trunkGeo, new THREE.MeshStandardMaterial({ roughness: 1 }), trees, (t, d, col) => { d.position.set(t.x, t.y - .2, t.z); d.scale.set(t.s, t.h, t.s); col.setHex(pick([0x5a3d24, 0x6a4a2a, 0x4e3420])); }, true);
  const blobs = []; trees.forEach(t => { for (let j = 0; j < 3; j++) blobs.push({ t, j }); });
  const greens = [0x2f7d32, 0x3b8f2f, 0x4a9a35, 0x2a6a2c, 0x5aa03a];
  inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: .95, flatShading: true }), blobs, (b, d, col) => {
    const a = b.j * 2.1 + b.t.x, o = b.j === 0 ? 0 : 1.3 * b.t.s;
    d.position.set(b.t.x + Math.cos(a) * o, b.t.y + b.t.h * (.85 + b.j * .1), b.t.z + Math.sin(a) * o);
    d.scale.set(2.5 * b.t.s, 1.7 * b.t.s, 2.5 * b.t.s); d.rotation.y = a; col.setHex(pick(greens));
  }, true);

  // bushes, rocks
  const bushes = [], rocks = [];
  for (let i = 0; i < 320; i++) { const r = Math.sqrt(rnd()) * 280, a = rnd() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r; if (r > 10 && riverDist(x, z) > 11) bushes.push({ x, z, y: hgt(x, z), s: .8 + rnd() * 1.1 }); }
  inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), bushes, (b, d, col) => { d.position.set(b.x, b.y + b.s * .35, b.z); d.scale.set(b.s * 1.2, b.s * .8, b.s * 1.2); col.setHex(pick([0x2d6a2c, 0x3a7d30, 0x4f8f35, 0x6b8e3a])); }, true);
  for (let i = 0; i < 170; i++) { const r = Math.sqrt(rnd()) * 280, a = rnd() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r; if (r > 8 && riverDist(x, z) > 4) rocks.push({ x, z, y: hgt(x, z), s: .5 + rnd() * 1.6, r: rnd() * 6 }); }
  inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: .95, flatShading: true }), rocks, (b, d, col) => { d.position.set(b.x, Math.max(b.y, WATER_Y) + b.s * .2, b.z); d.scale.set(b.s * 1.3, b.s * .7, b.s); d.rotation.y = b.r; col.setHex(pick([0x7d7a72, 0x8b857a, 0x6e6a62, 0x7a6f5c])); }, true);

  // grass tufts + flowers
  const grass = [], flowers = [];
  const GN = isMobile ? 3500 : 7000;
  for (let i = 0; grass.length < GN && i < GN * 2; i++) { const r = Math.sqrt(rnd()) * 300, a = rnd() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r, y = hgt(x, z); if (y > WATER_Y + .5) grass.push({ x, z, y, s: .6 + rnd() * 1.1, r: rnd() * 6 }); }
  inst(new THREE.ConeGeometry(.16, 1.1, 3).translate(0, .55, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), grass, (g, d, col) => { d.position.set(g.x, g.y, g.z); d.scale.set(g.s, g.s * (.8 + rnd() * .7), g.s); d.rotation.set((rnd() - .5) * .4, g.r, (rnd() - .5) * .4); col.setHex(pick([0x3f8f2c, 0x55a03a, 0x2f7a28, 0x6aa83c, 0x86b445])); }, false);
  for (let i = 0; i < 700; i++) { const r = Math.sqrt(rnd()) * 260, a = rnd() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r, y = hgt(x, z); if (y > WATER_Y + .7) flowers.push({ x, z, y }); }
  inst(new THREE.CylinderGeometry(.02, .02, .45, 4).translate(0, .22, 0), new THREE.MeshStandardMaterial({ color: 0x3a7a2a }), flowers, (f, d, col) => { d.position.set(f.x, f.y, f.z); col.setHex(0x3a7a2a); }, false);
  inst(new THREE.IcosahedronGeometry(.2, 0), new THREE.MeshStandardMaterial({ roughness: .6 }), flowers, (f, d, col) => { d.position.set(f.x, f.y + .48, f.z); col.setHex(pick([0xffd93b, 0xf25c54, 0xfff6e0, 0xb86adf, 0xff9f43])); }, false);
}
const world = {};

/* ---------- food ---------- */
const FOODS = {
  apple:    { pts: 10, grow: 1, w: 30, col: 0xd32f2f, name: 'Apple' },
  banana:   { pts: 15, grow: 2, w: 22, col: 0xf7d84a, name: 'Banana' },
  mango:    { pts: 20, grow: 2, w: 18, col: 0xf29b30, name: 'Mango' },
  berries:  { pts: 5,  grow: 1, w: 26, col: 0x7a3aa6, name: 'Berries' },
  mushroom: { pts: 30, grow: 3, w: 6,  col: 0xe53935, name: 'Mushroom' }
};
const FM = {};
const M = (c, r = .55) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
function foodMats() {
  Object.assign(FM, { red: M(0xd32f2f, .35), stem: M(0x5a3d24), leaf: M(0x3f8f2c), yellow: M(0xf7d84a, .45), tip: M(0x4a3420), orange: M(0xf29b30, .4), purple: M(0x7a3aa6, .3), cream: M(0xf1e6c8), white: M(0xffffff), cap: M(0xd8362f, .5) });
}
const bananaCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.65, .35, 0), new THREE.Vector3(0, -.15, 0), new THREE.Vector3(.65, .35, 0));
const bananaGeo = new THREE.TubeGeometry(bananaCurve, 12, .17, 8);
function mk(geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; }
function makeFood(type) {
  const g = new THREE.Group();
  if (type === 'apple') { g.add(mk(G.sphere, FM.red, 0, .5, 0, .5, .45, .5), mk(new THREE.CylinderGeometry(.04, .04, .25, 5), FM.stem, 0, .93, 0), mk(G.sphere, FM.leaf, .14, .98, 0, .16, .04, .09)); }
  else if (type === 'banana') { const b = new THREE.Mesh(bananaGeo, FM.yellow); b.position.y = .2; g.add(b, mk(G.sphere, FM.tip, -.65, .55, 0, .1), mk(G.sphere, FM.tip, .65, .55, 0, .1)); }
  else if (type === 'mango') { g.add(mk(G.sphere, FM.orange, 0, .55, 0, .48, .6, .42), mk(G.sphere, FM.leaf, .1, 1.12, 0, .2, .04, .1)); }
  else if (type === 'berries') { [[-.18, .2, 0], [.18, .2, .05], [0, .2, -.2], [0, .2, .2], [0, .46, 0], [.22, .42, -.12]].forEach(p => g.add(mk(G.sphere, FM.purple, p[0], p[1], p[2], .17))); g.add(mk(G.sphere, FM.leaf, 0, .64, 0, .2, .04, .12)); }
  else { g.add(mk(new THREE.CylinderGeometry(.15, .2, .5, 8), FM.cream, 0, .25, 0)); const cap = mk(new THREE.SphereGeometry(.55, 14, 8, 0, 6.283, 0, 1.5708), FM.cap, 0, .48, 0, 1, .8, 1); g.add(cap); [[.2, .85, .1], [-.25, .78, -.1], [.05, .92, -.2], [-.1, .88, .25]].forEach(p => g.add(mk(G.sphere, FM.white, p[0], p[1], p[2], .08))); }
  g.scale.setScalar(1.3); return g;
}
const foods = [];
function pickType() { let t = Math.random() * 102, k; for (k in FOODS) { t -= FOODS[k].w; if (t <= 0) return k; } return 'apple'; }
function spawnFood(cx, cz, rmin, rmax) {
  let x = 0, z = 0, y = 0;
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * 6.283, r = rand(rmin, rmax); x = cx + Math.cos(a) * r; z = cz + Math.sin(a) * r; y = hgt(x, z);
    if (Math.hypot(x, z) < LIMIT - 12 && y > WATER_Y + .4) break;
  }
  const type = pickType(), mesh = makeFood(type); mesh.position.set(x, y, z); mesh.rotation.y = Math.random() * 6; scene.add(mesh);
  return { type, mesh, x, z, y, ph: Math.random() * 6.28, ...FOODS[type] };
}
function initFoods() {
  foods.forEach(f => scene.remove(f.mesh)); foods.length = 0;
  for (let i = 0; i < 16; i++) foods.push(spawnFood(0, 0, 8, 48));
  for (let i = 0; i < 124; i++) foods.push(spawnFood(0, 0, 20, LIMIT - 10));
}

/* ---------- audio ---------- */
let actx = null, soundOn = store.get('sound', '1') !== '0';
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); return actx; }
function tone(f, d, type = 'sine', v = .15, slide = 0, delay = 0) {
  if (!soundOn) return; const a = audio(); if (!a) return; const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .03);
}
const sfx = {
  eat() { tone(300, .08, 'square', .06, 200); tone(520, .1, 'triangle', .16, 260, .05); tone(780, .12, 'triangle', .12, 200, .1); },
  bonus() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .14, 'triangle', .14, 0, i * .06)); },
  over() { tone(330, .3, 'sawtooth', .12, -160); tone(220, .45, 'sawtooth', .12, -120, .25); tone(110, .6, 'sawtooth', .1, -50, .55); },
  level() { tone(440, .12, 'square', .08); tone(660, .18, 'square', .08, 0, .12); },
  click() { tone(600, .05, 'triangle', .1); },
  chirp() { const b = rand(2200, 3200); for (let i = 0; i < 3; i++) tone(b, .07, 'sine', .035, 700, i * .11); }
};
let chirpT = 3;

/* ---------- particles + popups ---------- */
const parts = [], partPool = [], pGeo = new THREE.SphereGeometry(.13, 6, 5);
function burst(pos, color, n = 14) {
  for (let i = 0; i < n; i++) {
    let p = partPool.pop();
    if (!p) { p = { mesh: new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })), v: new THREE.Vector3(), life: 0 }; scene.add(p.mesh); }
    p.mesh.material.color.setHex(color); p.mesh.position.copy(pos); p.mesh.visible = true;
    p.v.set((Math.random() - .5) * 7, 2 + Math.random() * 5, (Math.random() - .5) * 7); p.life = .7; parts.push(p);
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.v.y -= 14 * dt; p.mesh.position.addScaledVector(p.v, dt); p.life -= dt; p.mesh.scale.setScalar(Math.max(p.life / .7, .01));
    if (p.life <= 0) { p.mesh.visible = false; partPool.push(p); parts.splice(i, 1); }
  }
}
const _v = new THREE.Vector3();
function popText(x, y, z, text) {
  _v.set(x, y + 1.5, z).project(camera); if (_v.z > 1) return;
  const el = document.createElement('div'); el.className = 'pop'; el.textContent = text;
  el.style.left = (_v.x * .5 + .5) * innerWidth + 'px'; el.style.top = (-_v.y * .5 + .5) * innerHeight + 'px';
  $('pops').appendChild(el); setTimeout(() => el.remove(), 1000);
}
let toastTimer = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200); }

/* ---------- snake ---------- */
let time = 0;
const easeOutBack = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
class Snake {
  constructor(o) {
    this.baseR = o.r; this.speedMul = o.speed || 1; this.turn = o.turn || 3.2; this.name = o.name || ''; this.kind = o.kind || 'player';
    this.group = new THREE.Group(); scene.add(this.group);
    const mat = c => new THREE.MeshStandardMaterial({ map: skinTex(c), roughness: .5, metalness: .05 });
    this.matA = mat(o.palette[0]); this.matB = mat(o.palette[1]); this.phase = Math.random() * 6;
    this.head = this.buildHead(); this.group.add(this.head);
    this.lunge = 0; this.lungeCd = rand(2, 5); this.wanderT = 0; this.wanderA = 0;
    this.reset(o.x, o.z, o.a, o.len);
  }
  buildHead() {
    const h = new THREE.Group(), sk = new THREE.Mesh(G.sphereHi, this.matA); sk.scale.set(1.45, .85, 1.05); sk.castShadow = true; h.add(sk);
    const eyeM = new THREE.MeshStandardMaterial({ color: 0xf4efd0, roughness: .3 }), pupM = new THREE.MeshBasicMaterial({ color: 0x111111 });
    for (const s of [-1, 1]) { h.add(mk(G.sphere, eyeM, .65, .42, .55 * s, .23), mk(G.sphere, pupM, .84, .45, .64 * s, .12)); }
    this.tongue = new THREE.Group(); this.tongue.position.set(1.4, -.08, 0);
    const tm = new THREE.MeshBasicMaterial({ color: 0xc62828 }), tg = new THREE.BoxGeometry(.8, .04, .07).translate(.4, 0, 0);
    for (const s of [-1, 1]) { const t = new THREE.Mesh(tg, tm); t.rotation.y = .32 * s; this.tongue.add(t); }
    h.add(this.tongue); return h;
  }
  get len() { return this.sx.length; }
  reset(x, z, a, len) {
    if (this.meshes) this.meshes.forEach(m => m && this.group.remove(m));
    this.meshes = []; this.sx = []; this.sz = []; this.born = []; this.x = x; this.z = z; this.a = a; this.speed = 0;
    this.pending = 0; this.growT = 0; this.bulges = []; this.pulse = 0; this.wave = 0; this.rad = this.baseR;
    for (let i = 0; i < len; i++) this.addSeg(true); this.render(0);
  }
  addSeg(instant) {
    const i = this.sx.length, sp = this.baseR;
    if (i === 0) { this.sx.push(this.x); this.sz.push(this.z); this.meshes.push(null); this.born.push(-10); return; }
    if (instant) { this.sx.push(this.x - Math.cos(this.a) * sp * i); this.sz.push(this.z - Math.sin(this.a) * sp * i); }
    else { this.sx.push(this.sx[i - 1]); this.sz.push(this.sz[i - 1]); }
    const m = new THREE.Mesh(G.sphere, i % 3 === 2 ? this.matB : this.matA); m.castShadow = true; this.group.add(m); this.meshes.push(m); this.born.push(instant ? -10 : time);
  }
  segRad(i) { const t = i / (this.len - 1 || 1); return i === 0 ? this.rad * 1.1 : this.rad * (1 - .62 * smooth((t - .5) / .5)); }
  eat(f) { this.pending = Math.min(this.pending + f.grow, MAX_LEN - this.len); this.pulse = 1; this.bulges.push(0); }
  update(dt, target, speed) {
    this.rad = this.baseR * (1 + Math.min(this.len, 120) * .004);
    const sp = this.rad;
    if (target !== null) this.a += clamp(wrapA(target - this.a), -this.turn * dt, this.turn * dt);
    const D = Math.hypot(this.x, this.z);
    if (D > LIMIT - 35) { const s = smooth((D - (LIMIT - 35)) / 35), lim = this.turn * dt * 2 * s; this.a += clamp(wrapA(Math.atan2(-this.z, -this.x) - this.a), -lim, lim); }
    this.x += Math.cos(this.a) * speed * dt; this.z += Math.sin(this.a) * speed * dt;
    const D2 = Math.hypot(this.x, this.z); if (D2 > LIMIT) { this.x *= LIMIT / D2; this.z *= LIMIT / D2; }
    this.speed = speed; this.sx[0] = this.x; this.sz[0] = this.z;
    for (let i = 1; i < this.len; i++) {
      const dx = this.sx[i - 1] - this.sx[i], dz = this.sz[i - 1] - this.sz[i], d = Math.hypot(dx, dz) || 1e-6;
      if (d > sp) { const k = (d - sp) / d; this.sx[i] += dx * k; this.sz[i] += dz * k; }
    }
    if (this.pending > 0 && this.len < MAX_LEN) { this.growT -= dt; if (this.growT <= 0) { this.addSeg(false); this.pending--; this.growT = .14; } }
    this.pulse = Math.max(0, this.pulse - dt * 4);
    for (let k = this.bulges.length - 1; k >= 0; k--) { this.bulges[k] += dt * 16; if (this.bulges[k] > this.len) this.bulges.splice(k, 1); }
    this.render(dt);
  }
  render(dt) {
    const n = this.len; this.wave += dt * this.speed * .55;
    const sf = .5 + .5 * Math.min(this.speed / PLAYER_SPEED, 1.2);
    for (let i = 0; i < n; i++) {
      const ip = Math.max(i - 1, 0), inx = Math.min(i + 1, n - 1);
      let dx = this.sx[ip] - this.sx[inx], dz = this.sz[ip] - this.sz[inx]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const off = Math.sin(this.wave - i * .6) * (i === 0 ? 0 : .32 * this.rad * smooth(i / 5) * sf);
      const px = this.sx[i] - dz * off, pz = this.sz[i] + dx * off;
      if (i === 0) {
        const sc = this.rad * 1.15 * (1 + .2 * this.pulse);
        this.head.position.set(px, Math.max(hgt(px, pz), WATER_Y) + this.rad * .8, pz); this.head.rotation.y = -this.a; this.head.scale.setScalar(sc);
        this.tongue.scale.x = .15 + .85 * Math.pow(Math.max(0, Math.sin(time * 4 + this.phase)), 3); continue;
      }
      let sc = this.segRad(i);
      for (const b of this.bulges) sc *= 1 + .4 * Math.max(0, 1 - Math.abs(i - b) / 2.2);
      const age = time - this.born[i]; if (age < .4) sc *= Math.max(.01, easeOutBack(age / .4));
      const m = this.meshes[i]; m.position.set(px, Math.max(hgt(px, pz), WATER_Y) + sc * .85, pz); m.scale.setScalar(sc);
    }
  }
  dispose() { scene.remove(this.group); this.matA.map.dispose(); this.matB.map.dispose(); this.matA.dispose(); this.matB.dispose(); }
}

/* ---------- game state ---------- */
let state = 'loading', mode = 'survival', score = 0, level = 1, player = null, gameTime = 0, endReason = '';
const enemies = [];
const ENEMY_TYPES = [
  { name: 'Hunter Python', kind: 'hunter', r: .95, len: 22, speed: .8, turn: 2.5, palette: [0x7a2e1b, 0x3a1c12] },
  { name: 'Ambusher Cobra', kind: 'ambush', r: .8, len: 16, speed: .84, turn: 2.9, palette: [0xc9791e, 0x3a2a14] },
  { name: 'Giant Anaconda', kind: 'hunter', r: 1.5, len: 34, speed: .62, turn: 1.9, palette: [0x4d5a2a, 0x2c3318] },
  { name: 'Swift Viper', kind: 'ambush', r: .6, len: 12, speed: .95, turn: 3.2, palette: [0x8a8f3a, 0x4a4a1e] },
  { name: 'Roaming Boa', kind: 'wander', r: 1.0, len: 20, speed: .55, turn: 2.2, palette: [0x8a6a3a, 0x4e3a20] }
];
let enemyCycle = 0;
const diffMul = () => Math.min(.9 + .05 * (level - 1), 1.15);
const bestKey = m => 'best.' + m;
const getBest = m => parseInt(store.get(bestKey(m), '0'), 10) || 0;

function placeEnemy(e) {
  for (let i = 0; i < 20; i++) {
    const a = Math.random() * 6.283, r = rand(75, 110), x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
    if (Math.hypot(x, z) < LIMIT - 15) { e.reset(x, z, Math.atan2(player.z - z, player.x - x), e.startLen); return; }
  }
  e.reset(-player.x * .8, -player.z * .8, 0, e.startLen);
}
function spawnEnemy() {
  const t = ENEMY_TYPES[enemyCycle++ % ENEMY_TYPES.length];
  const e = new Snake({ ...t, x: 0, z: 0, a: 0, len: 4 }); e.startLen = t.len + level * 2; e.speedMul = t.speed; e.brain = t.kind; placeEnemy(e); enemies.push(e);
}
function startGame(m) {
  mode = m; score = 0; level = 1; gameTime = 0; time = 0;
  enemies.forEach(e => e.dispose()); enemies.length = 0;
  player.reset(0, 0, -Math.PI / 2, 10); initFoods();
  camera.position.set(0, 40, 20); updateCamera(0, true);
  ['menu', 'pause', 'over'].forEach(id => $(id).classList.add('hidden'));
  $('hud').classList.remove('hidden'); $('hudMode').textContent = m === 'survival' ? 'Jungle Survival' : 'Snake Escape';
  $('rowDanger').style.display = m === 'escape' ? '' : 'none';
  if (m === 'escape') for (let i = 0; i < 3; i++) spawnEnemy();
  getBestCached = getBest(m); state = 'playing'; updateHud(true); toast(m === 'survival' ? 'Eat fruit to grow!' : 'Stay away from the other snakes!');
}
function gameOver(reason) {
  if (state !== 'playing') return; state = 'over'; sfx.over();
  const s = Math.floor(score), prev = getBest(mode), nb = s > prev; if (nb) store.set(bestKey(mode), String(s));
  $('overReason').textContent = reason; $('overScore').textContent = s; $('overLen').textContent = player.len; $('overBest').textContent = Math.max(s, prev);
  $('newBest').classList.toggle('hidden', !nb);
  setTimeout(() => { if (state === 'over') $('over').classList.remove('hidden'); }, 700);
}
function toMenu() {
  state = 'menu'; enemies.forEach(e => e.dispose()); enemies.length = 0; player.reset(0, 0, -Math.PI / 2, 24); initFoods();
  ['pause', 'over'].forEach(id => $(id).classList.add('hidden')); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden');
  $('bestSurvival').textContent = getBest('survival'); $('bestEscape').textContent = getBest('escape'); time = 0;
}
function pauseGame() { if (state !== 'playing') return; state = 'paused'; $('pause').classList.remove('hidden'); }
function resumeGame() { if (state !== 'paused') return; state = 'playing'; $('pause').classList.add('hidden'); last = performance.now(); }

/* ---------- eating / AI / collisions ---------- */
function checkEat(s, isPlayer) {
  const reach = s.rad * 1.25 + .75;
  for (let i = 0; i < foods.length; i++) {
    const f = foods[i], dx = f.x - s.x, dz = f.z - s.z; if (dx * dx + dz * dz > reach * reach) continue;
    s.eat(f); scene.remove(f.mesh);
    if (isPlayer) {
      score += f.pts; burst(f.mesh.position.clone().setY(f.y + .8), f.col, 16); popText(f.x, f.y + .8, f.z, '+' + f.pts + ' ' + f.name);
      f.pts >= 20 ? sfx.bonus() : sfx.eat();
    }
    foods[i] = spawnFood(player.x, player.z, 25, 100);
  }
}
function seekFood(e, range) {
  let best = null, bd = range * range;
  for (const f of foods) { const dx = f.x - e.x, dz = f.z - e.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = f; } }
  return best;
}
function updateEnemies(dt) {
  const spdBase = PLAYER_SPEED * diffMul();
  for (const e of enemies) {
    const dx = player.x - e.x, dz = player.z - e.z, dist = Math.hypot(dx, dz);
    if (dist > 175) { placeEnemy(e); continue; }
    let tx = null, tz = null, boost = 1;
    e.lungeCd -= dt; if (e.lunge > 0) { e.lunge -= dt; boost = 1.25; }
    if (e.brain === 'hunter' && dist < 95) {
      tx = player.x; tz = player.z;
      if (dist < 15 && e.lungeCd <= 0) { e.lunge = 1.1; e.lungeCd = 7; }
    } else if (e.brain === 'ambush' && dist < 85) {
      const lead = clamp(dist / (e.speedMul * spdBase + 1), 0, 2.2);
      tx = player.x + Math.cos(player.a) * PLAYER_SPEED * lead; tz = player.z + Math.sin(player.a) * PLAYER_SPEED * lead;
      if (dist < 11) { tx = player.x; tz = player.z; }
    } else if (e.brain === 'wander' && dist < 24) { tx = player.x; tz = player.z; }
    if (tx === null) {
      const f = seekFood(e, 45);
      if (f) { tx = f.x; tz = f.z; } else { e.wanderT -= dt; if (e.wanderT <= 0) { e.wanderA = Math.random() * 6.283; e.wanderT = rand(2, 5); } tx = e.x + Math.cos(e.wanderA) * 20; tz = e.z + Math.sin(e.wanderA) * 20; }
    }
    e.update(dt, Math.atan2(tz - e.z, tx - e.x), e.speedMul * spdBase * boost);
    checkEat(e, false);
  }
}
function checkCollisions() {
  if (gameTime < 2.5) return;
  const pr = player.rad;
  for (const e of enemies) {
    const dx = e.x - player.x, dz = e.z - player.z; if (dx * dx + dz * dz > (e.len * e.rad + 20) * (e.len * e.rad + 20)) continue;
    for (let j = 0; j < e.len; j++) {
      const ddx = e.sx[j] - player.x, ddz = e.sz[j] - player.z, r = (e.segRad(j) + pr) * .85;
      if (ddx * ddx + ddz * ddz < r * r) return gameOver('You ran into the ' + e.name + '!');
    }
    const hr = (e.segRad(0) + pr) * .85;
    for (let j = 4; j < player.len; j++) { const ddx = e.x - player.sx[j], ddz = e.z - player.sz[j]; if (ddx * ddx + ddz * ddz < hr * hr) return gameOver('The ' + e.name + ' caught your tail!'); }
  }
}

/* ---------- input ---------- */
const keys = {}, joy = { on: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
const coarse = matchMedia('(pointer:coarse)').matches, joyEl = $('joy'), knob = $('joyKnob');
function joyHome() { joyEl.style.left = ''; joyEl.style.top = ''; joyEl.style.bottom = ''; knob.style.transform = ''; joyEl.classList.toggle('show', coarse && state === 'playing'); }
addEventListener('keydown', e => {
  const k = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
  keys[k] = true;
  if (k === 'KeyP' || k === 'Escape') { state === 'playing' ? pauseGame() : state === 'paused' && resumeGame(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (state === 'playing') pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') pauseGame(); });
canvas.addEventListener('pointerdown', e => {
  if (state !== 'playing' || joy.on) return; joy.on = true; joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
  joyEl.style.left = (e.clientX - 60) + 'px'; joyEl.style.top = (e.clientY - 60) + 'px'; joyEl.style.bottom = 'auto'; joyEl.classList.add('show');
  canvas.setPointerCapture(e.pointerId); audio();
});
canvas.addEventListener('pointermove', e => {
  if (!joy.on || e.pointerId !== joy.id) return;
  let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const l = Math.hypot(dx, dy), max = 55; if (l > max) { dx *= max / l; dy *= max / l; }
  joy.x = dx / max; joy.y = dy / max; knob.style.transform = `translate(${dx}px,${dy}px)`;
});
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.on = false; joy.x = joy.y = 0; joyHome(); };
canvas.addEventListener('pointerup', joyEnd); canvas.addEventListener('pointercancel', joyEnd);
function getInput() {
  const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x;
  const iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joy.y;
  return Math.hypot(ix, iz) > .25 ? Math.atan2(iz, ix) : null;   // screen-up = world -Z, screen-right = world +X
}

/* ---------- camera ---------- */
const camTarget = new THREE.Vector3(), lookV = new THREE.Vector3(), headV = new THREE.Vector3();
function updateCamera(dt, hard) {
  const k = 1 + Math.min(player.len, 100) * .006, hy = Math.max(hgt(player.x, player.z), WATER_Y);
  headV.set(player.x, hy, player.z); camTarget.set(player.x, hy + 22 * k, player.z + 12 * k);
  const f = hard ? 1 : 1 - Math.exp(-5 * dt);
  camera.position.lerp(camTarget, f); lookV.lerp(headV, hard ? 1 : 1 - Math.exp(-7 * dt)); camera.lookAt(lookV);
  sun.position.set(player.x + 45, hy + 70, player.z + 30); sun.target.position.copy(headV);
  world.sky.position.copy(camera.position); world.sunDisc.position.set(camera.position.x + 450, 480, camera.position.z + 300);
}

/* ---------- HUD / minimap ---------- */
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHud() {
  setText('hudScore', Math.floor(score)); setText('hudLen', player.len); setText('hudBest', Math.max(getBestCached, Math.floor(score))); setText('hudLevel', level);
}
let getBestCached = 0;
const mctx = $('mini').getContext('2d');
function drawMini() {
  const W = 120, c = 60, s = c / 85; mctx.clearRect(0, 0, W, W); mctx.save(); mctx.beginPath(); mctx.arc(c, c, c - 1, 0, 6.283); mctx.clip();
  mctx.fillStyle = 'rgba(38,70,30,.78)'; mctx.fill();
  mctx.strokeStyle = 'rgba(190,150,80,.9)'; mctx.lineWidth = 4; mctx.beginPath(); mctx.arc(c - player.x * s, c - player.z * s, LIMIT * s, 0, 6.283); mctx.stroke();
  mctx.fillStyle = '#f1c453'; for (const f of foods) { const x = c + (f.x - player.x) * s, y = c + (f.z - player.z) * s; if ((x - c) ** 2 + (y - c) ** 2 < c * c) mctx.fillRect(x - 1, y - 1, 2.5, 2.5); }
  mctx.fillStyle = '#e53935'; for (const e of enemies) { mctx.beginPath(); mctx.arc(c + (e.x - player.x) * s, c + (e.z - player.z) * s, 3.2, 0, 6.283); mctx.fill(); }
  mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.arc(c, c, 3.6, 0, 6.283); mctx.fill(); mctx.restore();
}

/* ---------- main loop ---------- */
let last = performance.now(), frame = 0;
function updateGame(dt) {
  time += dt; gameTime += dt;
  player.update(dt, getInput(), PLAYER_SPEED); checkEat(player, true);
  if (mode === 'escape') {
    score += dt * 2;
    const nl = 1 + Math.floor(gameTime / 25);
    if (nl !== level) { level = nl; sfx.level(); toast('Danger level ' + level + '!'); if (enemies.length < Math.min(2 + level, 9)) spawnEnemy(); }
    updateEnemies(dt); checkCollisions();
  }
  getBestCached = getBest(mode); updateHud();
  chirpT -= dt; if (chirpT <= 0) { sfx.chirp(); chirpT = rand(4, 10); }
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, .05); last = now;
  if (state === 'playing') updateGame(dt);
  else if (state === 'menu') { time += dt; player.update(dt, time * .7, 6); }
  const t = now / 1000;
  for (const f of foods) { f.mesh.position.y = f.y + .1 + .1 * Math.sin(t * 2 + f.ph); if (state !== 'paused') f.mesh.rotation.y += dt * .8; }
  world.water.material.map.offset.set(t * .004, t * .002);
  updateParts(dt); updateCamera(dt, false);
  renderer.render(scene, camera);
  if (state === 'playing' && (++frame & 1)) drawMini();
}

/* ---------- UI wiring ---------- */
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 1 ? 72 : 55; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));
function updateSoundBtn() { $('btnSound').textContent = 'Sound: ' + (soundOn ? 'On' : 'Off'); }
document.querySelectorAll('.card').forEach(b => b.addEventListener('click', () => { audio(); sfx.click(); startGame(b.dataset.mode); joyHome(); }));
$('btnPause').addEventListener('click', () => { sfx.click(); state === 'playing' ? pauseGame() : resumeGame(); });
$('btnResume').addEventListener('click', () => { sfx.click(); resumeGame(); });
$('btnSound').addEventListener('click', () => { soundOn = !soundOn; store.set('sound', soundOn ? '1' : '0'); updateSoundBtn(); if (soundOn) { audio(); sfx.click(); } });
$('btnRestart').addEventListener('click', () => { sfx.click(); startGame(mode); joyHome(); });
$('btnPauseMenu').addEventListener('click', () => { sfx.click(); toMenu(); joyHome(); });
$('btnOverMenu').addEventListener('click', () => { sfx.click(); toMenu(); joyHome(); });

/* ---------- boot ---------- */
try {
  foodMats(); buildWorld(); resize(); updateSoundBtn();
  player = new Snake({ kind: 'player', r: .9, speed: 1, turn: 3.4, x: 0, z: 0, a: -Math.PI / 2, len: 24, name: 'You', palette: [0x4c9a2a, 0xe0b83c] });
  toMenu(); camera.position.set(0, 30, 20); updateCamera(0, true);
  $('loading').classList.add('hidden'); requestAnimationFrame(loop);
} catch (err) {
  console.error(err); $('loadText').textContent = 'Something went wrong while loading the jungle: ' + err.message;
}
})();
