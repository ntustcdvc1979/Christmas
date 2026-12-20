// 投影幕的 3D 場景：聖誕樹、下雪、樹下的禮物照片、樹上的祝福吊牌。
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';

const C = {
  ink: 0x4a1c12, green: 0x3d8a4d, greenDark: 0x24572f, red: 0xd8281f, gold: 0xfbc740,
  cream: 0xfef3ea, peach: 0xfed7ac, snow: 0xf3f6ff, trunk: 0x8a5330,
};
const FONT = "'Huninn','PingFang TC','Microsoft JhengHei',sans-serif";
const TREE = { base: 2.5, top: 9.6, r: 3.35 };
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const back = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

const ramp = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra });

// 用放大的背面做描邊，讓 3D 物件有文宣插畫的線條感
function outlineMaterial(width) {
  const m = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>',
      `vec3 transformed = position + normalize(normal) * ${width.toFixed(3)};`);
  };
  m.customProgramCacheKey = () => `outline${width}`;
  return m;
}
const OUT = outlineMaterial(0.045);
const OUT_THIN = outlineMaterial(0.025);
function inked(geo, mat, thin) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, mat), new THREE.Mesh(geo, thin ? OUT_THIN : OUT));
  return g;
}

function glowTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => r.addColorStop(o, col));
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const warm = glowTexture([[0, 'rgba(255,236,170,1)'], [0.25, 'rgba(255,208,110,.55)'], [1, 'rgba(255,190,90,0)']]);
// 星星的光：往外平滑衰減到零，才不會在夜空上看出一圈邊界
const starlight = glowTexture(Array.from({ length: 17 }, (_, i) => {
  const d = i / 16;
  const a = (Math.exp(-5 * d * d) - Math.exp(-5)) / (1 - Math.exp(-5));
  return [d, `rgba(255,${Math.round(205 - 70 * d)},${Math.round(80 - 50 * d)},${a.toFixed(3)})`];
}));
const flake = glowTexture([[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]);

function glow(size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: warm, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  s.scale.setScalar(size);
  return s;
}

/* ---------- 樹 ---------- */
function skirt(r, h, lobes, phase) {
  // 一層裙擺：下緣有圓弧垂墜，像文宣裡的樹
  const seg = lobes * 12;
  const rows = 7;
  const pos = [];
  const idx = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const wave = Math.abs(Math.sin((a * lobes) / 2 + phase));
      const rad = r * (0.1 + 0.9 * v ** 1.15) * (1 + 0.07 * wave * v ** 3);
      pos.push(Math.cos(a) * rad, h * (1 - v) - 0.34 * wave * v ** 4, Math.sin(a) * rad);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * w + i;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  // 底部封起來，往內縮一點
  const start = pos.length / 3;
  for (let i = 0; i <= seg; i++) {
    const k = (rows * w + i) * 3;
    pos.push(pos[k] * 0.3, 0.25, pos[k + 2] * 0.3);
  }
  for (let i = 0; i < seg; i++) {
    const a = rows * w + i;
    idx.push(a, a + 1, start + i, a + 1, start + i + 1, start + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 樹表面在某個高度的半徑（裝飾品用）
const surface = (y) => {
  const t = (y - TREE.base) / (TREE.top - TREE.base);
  return TREE.r * (1 - t) * 0.94 + 0.22;
};

function makeTree(bulbs) {
  const tree = new THREE.Group();
  const trunk = inked(new THREE.CylinderGeometry(0.5, 0.66, 2.6, 20), toon(C.trunk));
  trunk.position.y = 1.2;
  tree.add(trunk);

  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const t = i / layers;
    const r = TREE.r * (1 - t) * 1.04 + 0.12;
    const h = 2.35 - t * 0.5;
    const layer = inked(skirt(r, h, 11 - i, i * 0.9), toon(i % 2 ? C.green : 0x357c45, { side: THREE.DoubleSide }));
    layer.position.y = TREE.base + t * (TREE.top - TREE.base) * 0.94;
    tree.add(layer);
  }

  // 黃色彩帶和燈泡
  const pts = [];
  const turns = 5;
  for (let i = 0; i <= 260; i++) {
    const t = i / 260;
    const y = TREE.base + 0.35 + t * 6.2;
    const a = t * turns * Math.PI * 2;
    const r = surface(y) + 0.1 + 0.05 * Math.sin(a * 5);
    pts.push(new THREE.Vector3(Math.cos(a) * r, y - 0.1 * Math.sin(a * 2.5) ** 2, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  tree.add(inked(new THREE.TubeGeometry(curve, 420, 0.055, 8), toon(C.gold, { emissive: 0x7a4d00 }), true));
  const bulbGeo = new THREE.SphereGeometry(0.13, 16, 12);
  for (let i = 0; i < 46; i++) {
    const p = curve.getPointAt((i + 0.5) / 46);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });
    const b = new THREE.Mesh(bulbGeo, mat);
    b.position.copy(p).multiply(new THREE.Vector3(1.03, 1, 1.03));
    const g = glow(0.95, 0.6);
    g.position.copy(b.position);
    tree.add(b, g);
    bulbs.push({ mat, glow: g, phase: Math.random() * 6.3 });
  }

  // 紅色圓球
  const ball = new THREE.SphereGeometry(0.25, 24, 18);
  const shine = new THREE.SphereGeometry(0.06, 10, 8);
  for (let i = 0; i < 26; i++) {
    const t = (i + 0.5) / 26;
    const y = TREE.base + 0.25 + t ** 1.25 * 5.9;
    const a = i * 2.39996 + 0.6;
    const r = surface(y) + 0.14;
    const o = inked(ball, toon(i % 4 === 3 ? C.gold : C.red), true);
    o.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    o.scale.setScalar(1 - t * 0.35);
    const s = new THREE.Mesh(shine, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    s.position.set(Math.cos(a) * 0.2 - Math.sin(a) * -0.08, 0.13, Math.sin(a) * 0.2 - Math.cos(a) * 0.08);
    o.add(s);
    tree.add(o);
  }
  return tree;
}

function makeStar() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.42 : 0.85;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 4 });
  geo.center();
  return inked(geo, toon(C.gold, { emissive: 0x8a5a00 }));
}

function makeBox(w, h, color, ribbon) {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = inked(geo, mat, true); m.position.set(x, y, z); g.add(m); };
  add(new THREE.BoxGeometry(w, h, w), toon(color), 0, h / 2, 0);
  add(new THREE.BoxGeometry(w * 1.1, h * 0.22, w * 1.1), toon(color), 0, h, 0);
  const rib = toon(ribbon);
  add(new THREE.BoxGeometry(w * 0.2, h * 1.14, w * 1.14), rib, 0, h * 0.56, 0);
  add(new THREE.BoxGeometry(w * 1.14, h * 1.14, w * 0.2), rib, 0, h * 0.56, 0);
  for (const s of [-1, 1]) {
    const loop = inked(new THREE.TorusGeometry(w * 0.15, w * 0.055, 10, 20), rib, true);
    loop.position.set(s * w * 0.16, h * 1.25, 0);
    loop.rotation.z = s * 0.5;
    loop.scale.x = 1.3;
    g.add(loop);
  }
  return g;
}

function smallPine(scale) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(1.1 - i * 0.28, 1.4, 12), toon(0x2a5f58));
    m.position.y = 0.9 + i * 0.75;
    g.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.52 - i * 0.13, 0.66, 12), toon(0xdfe8ff));
    cap.position.y = 1.29 + i * 0.75;
    g.add(cap);
  }
  g.scale.setScalar(scale);
  return g;
}

/* ---------- 背景 ---------- */
function sky() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 576;
  const g = c.getContext('2d');
  const l = g.createLinearGradient(0, 0, 0, 576);
  l.addColorStop(0, '#101d45');
  l.addColorStop(0.5, '#233a78');
  l.addColorStop(0.8, '#5d5c9c');
  l.addColorStop(1, '#a583a8');
  g.fillStyle = l;
  g.fillRect(0, 0, 1024, 576);
  for (let i = 0; i < 130; i++) {
    g.globalAlpha = rand(0.25, 0.85);
    g.fillStyle = '#fff6d8';
    g.beginPath();
    g.arc(rand(0, 1024), rand(0, 330), rand(0.5, 1.5), 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function snow(count) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    pos.set([rand(-17, 17), rand(0, 17), rand(-12, 13)], i * 3);
    seed.set([rand(0, 6.28), rand(0.5, 1.25)], i * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, map: { value: flake }, scale: { value: 1 } },
    vertexShader: `attribute vec2 seed; uniform float time, scale;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * seed.y * .95, 17.) - 1.;
        p.x += sin(time * .5 * seed.y + seed.x) * .8;
        p.z += cos(time * .4 + seed.x) * .4;
        vec4 m = modelViewMatrix * vec4(p, 1.);
        gl_PointSize = scale * (.09 + .07 * seed.y) / -m.z;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: `uniform sampler2D map;
      void main() { gl_FragColor = vec4(1., 1., 1., texture2D(map, gl_PointCoord).a * .9); }`,
  });
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  return p;
}

/* ---------- 照片與吊牌的貼圖 ---------- */
function fit(g, text, max, size, min = 14) {
  let s = size;
  do { g.font = `${s}px ${FONT}`; s -= 2; } while (g.measureText(text).width > max && s > min);
  while (g.measureText(text).width > max && text.length > 1) text = `${text.slice(0, -2)}…`;
  return text;
}
export function wrap(g, text, max) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    // 英文單字不拆開，中文逐字換行
    for (const w of para.match(/[A-Za-z0-9'’.,!?]+\s*|./gu) || []) {
      if (line && g.measureText(line + w).width > max) { lines.push(line); line = w.trimStart(); } else line += w;
    }
    lines.push(line);
  }
  return lines;
}
function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
async function cardTexture(gift, to) {
  const c = document.createElement('canvas');
  c.width = 400; c.height = 480;
  const g = c.getContext('2d');
  g.fillStyle = '#4a1c12';
  g.beginPath(); g.roundRect(0, 0, 400, 480, 22); g.fill();
  g.fillStyle = '#fffaf4';
  g.beginPath(); g.roundRect(8, 8, 384, 464, 16); g.fill();
  g.fillStyle = '#fed7ac';
  g.fillRect(26, 26, 348, 348);
  try {
    const img = new Image();
    img.src = gift.photo;
    await img.decode();
    const s = Math.min(img.width, img.height);
    g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 26, 26, 348, 348);
  } catch { /* 照片壞掉時保留底色 */ }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = to ? '#c4201a' : '#4a1c12';
  const label = to ? `${gift.giver} → ${to}` : gift.giver;
  g.fillText(fit(g, label, 350, 58, 26), 200, 426);
  return texture(c);
}
function tagTexture(wish) {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 380;
  const g = c.getContext('2d');
  const shape = (i, color) => {
    g.fillStyle = color;
    g.beginPath(); g.roundRect(i, i, 320 - i * 2, 380 - i * 2, [110 - i, 110 - i, 34 - i, 34 - i]); g.fill();
  };
  shape(0, '#4a1c12');
  shape(9, '#fffaf4');
  g.fillStyle = '#fbc740'; g.strokeStyle = '#4a1c12'; g.lineWidth = 7;
  g.beginPath(); g.arc(160, 42, 15, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#4a1c12';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = wish.text.length <= 10 ? 64 : 52;
  let lines;
  do {
    g.font = `${size}px ${FONT}`;
    lines = wrap(g, wish.text, 262);
    size -= 3;
  } while (size > 18 && (lines.length * size * 1.25 > 220
    || (size > 36 && lines.length > 1 && lines.at(-1).length < 2)));   // 不讓最後一行只剩一個字
  const lh = (size + 3) * 1.22;
  lines.forEach((l, i) => g.fillText(l, 160, 188 + (i - (lines.length - 1) / 2) * lh));
  g.fillStyle = '#c4201a';
  g.fillText(fit(g, wish.name, 250, 34, 18), 160, 338);
  return texture(c);
}

/* ---------- 場景 ---------- */
export class TreeScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.scene.background = sky();
    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 100);
    this.clock = new THREE.Clock();
    this.time = 0;
    this.tweens = new Set();
    this.bulbs = [];
    this.cards = new Map();
    this.tags = new Map();

    this.scene.add(new THREE.HemisphereLight(0xdfe6ff, 0xffc890, 1.5));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.3);
    key.position.set(-5, 10, 9);
    this.scene.add(key);

    this.tree = makeTree(this.bulbs);
    this.scene.add(this.tree);
    this.star = makeStar();
    this.star.position.y = TREE.top + 0.95;
    this.scene.add(this.star);
    // 光暈固定在星星後面，不跟著轉，避免穿過星星讓某個角突然變亮
    this.starGlow = glow(5, 0.8);
    this.starGlow.material.map = starlight;
    this.starGlow.position.set(0, TREE.top + 0.95, -1.2);
    this.scene.add(this.starGlow);

    const halo = glow(15, 0.5);
    halo.position.set(0, 4.4, -3.5);
    this.scene.add(halo);

    // 雪地與遠方的山丘、小樹
    const ground = new THREE.Mesh(new THREE.SphereGeometry(60, 64, 32), toon(C.snow));
    ground.position.set(0, -60, 0);
    this.scene.add(ground);
    for (const [x, z, r, col] of [[-13, -15, 9, 0xb9c4ec], [12, -17, 10, 0xaab6e6], [1, -23, 13, 0x8f9dd6]]) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 24), new THREE.MeshBasicMaterial({ color: col }));
      hill.position.set(x, -r * 0.82 - 1.4, z);
      hill.scale.x = 1.5;
      this.scene.add(hill);
    }
    for (const [x, z, s] of [[-8.6, -6, 1.25], [-11, -8, 1.6], [-6.5, -9, 1], [8.8, -6.5, 1.35], [11.4, -9, 1.7], [6.6, -9.5, 1.05]]) {
      const p = smallPine(s);
      p.position.set(x, -0.5 - (x * x + z * z) / 130, z);
      this.scene.add(p);
    }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(17, 12), new THREE.MeshBasicMaterial({
      map: warm, transparent: true, opacity: 0.6, depthWrite: false,
    }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.08, 1.2);
    this.scene.add(pool);

    // 圍在樹幹旁的禮物盒
    [[-2.5, 1.6, 1.15, 0.95, C.red, C.gold], [2.6, 1.5, 1.3, 1, 0x357c45, C.red], [-1.1, 2.5, 0.9, 0.75, C.gold, C.red],
      [1.1, 2.7, 1, 0.65, C.cream, 0x357c45], [-3.9, 0.7, 0.95, 1.3, 0x357c45, C.gold], [4, 0.6, 0.9, 1.15, C.red, C.cream],
      [0, 1.7, 1, 1.15, 0x5670b8, C.cream]].forEach(([x, z, w, h, a, b], i) => {
      const box = makeBox(w, h, a, b);
      box.position.set(x, -(x * x + z * z) / 120, z);
      box.rotation.y = i * 0.7 + 0.3;
      this.scene.add(box);
    });

    this.snow = snow(1100);
    this.scene.add(this.snow);

    this.resize();
    addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 畫面越窄就退越遠，確保整棵樹和照片都在畫面裡
    this.dist = 23.6 * Math.max(1, 1.5 / this.camera.aspect);
    this.camera.updateProjectionMatrix();
    this.snow.material.uniforms.scale.value = h * Math.min(devicePixelRatio, 2) * 1.64;
    this.layout();
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.time += dt;
    this.camera.position.set(Math.sin(t * 0.11) * 0.7, 5.1 + Math.sin(t * 0.17) * 0.15, this.dist);
    this.camera.lookAt(0, 4.95, 0);
    this.tree.rotation.y = t * 0.09;
    this.star.rotation.y = Math.sin(t * 0.7) * 0.45;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.3);
    this.starGlow.scale.setScalar(4.7 + 0.6 * pulse);
    this.starGlow.material.opacity = 0.65 + 0.25 * pulse;
    for (const b of this.bulbs) {
      const k = 0.55 + 0.45 * Math.sin(t * 1.9 + b.phase);
      b.glow.material.opacity = 0.25 + 0.6 * k;
      b.mat.color.setRGB(1, 0.72 + 0.24 * k, 0.35 + 0.4 * k);
    }
    for (const tag of this.tags.values()) {
      tag.pivot.rotation.z = Math.sin(t * 1.5 + tag.phase) * (0.07 + tag.kick);
      tag.kick *= 0.985;
    }
    this.snow.material.uniforms.time.value = t;
    for (const tw of this.tweens) {
      tw.t += dt;
      const k = Math.max(0, Math.min(1, (tw.t - tw.delay) / tw.dur));
      tw.fn(k);
      if (k === 1) { this.tweens.delete(tw); tw.done(); }
    }
    this.renderer.render(this.scene, this.camera);
  }

  tween(dur, fn, delay = 0) {
    return new Promise((done) => { this.tweens.add({ t: 0, dur, delay, fn, done }); });
  }

  /* ---------- 樹下的照片 ---------- */
  slots(n) {
    const front = this.dist - 18;   // 最前排和鏡頭的距離固定
    const width = 2 * 18 * Math.tan((17 * Math.PI) / 180) * this.camera.aspect * 0.84;
    let best = null;
    for (let rows = 1; rows <= 4; rows++) {
      const per = Math.ceil(n / rows);
      const w = Math.min(1.6, width / per / 1.07, 3 / (1.2 + (rows - 1) * 1.1));
      // 多一排會擋到樹，照片要明顯變大才值得
      if (!best || w > best.w * 1.18) best = { rows, per, w };
    }
    const { rows, per, w } = best;
    const out = [];
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / per);
      const inRow = Math.min(per, n - row * per);
      const x = (i % per - (inRow - 1) / 2) * w * 1.07;
      const z = front - row * 0.5;
      out.push({ x, y: -(x * x * 0.25 + 31) / 120 + w * 0.62 + row * w * 1.1, z: z - Math.abs(x) * 0.06, w });
    }
    return out;
  }

  layout(animate = true) {
    const list = [...this.cards.values()];
    const slots = this.slots(list.length || 1);
    list.forEach((card, i) => {
      const s = slots[i];
      card.slot = s;
      if (card.busy || !card.mesh) return;
      this.settle(card, animate ? 0.7 : 0);
    });
  }

  settle(card, dur) {
    const { mesh, slot } = card;
    const from = { p: mesh.position.clone(), s: mesh.scale.x, r: mesh.rotation.clone() };
    const token = card.token = {};
    const put = (k) => {
      if (card.token !== token) return;
      const e = ease(k);
      mesh.position.lerpVectors(from.p, new THREE.Vector3(slot.x, slot.y, slot.z), e);
      mesh.scale.setScalar(from.s + (slot.w - from.s) * e);
      mesh.rotation.set(from.r.x + (-0.1 - from.r.x) * e, from.r.y * (1 - e) - slot.x * 0.02 * e, from.r.z + (card.tilt - from.r.z) * e);
    };
    if (!dur) { put(1); return Promise.resolve(); }
    return this.tween(dur, put);
  }

  async setGift(gift, { hidden = false, to = null } = {}) {
    let card = this.cards.get(gift.id);
    const fresh = !card;
    if (fresh) {
      card = { tilt: rand(-0.06, 0.06), busy: hidden };
      this.cards.set(gift.id, card);
    }
    card.want = (card.want || 0) + 1;
    const turn = card.want;
    const tex = await cardTexture(gift, to);
    if (card.want !== turn || this.cards.get(gift.id) !== card) { tex.dispose(); return; }
    if (card.mesh) {
      card.mesh.material.map.dispose();
      card.mesh.material.map = tex;
      return;
    }
    card.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1.2),
      new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }),
    );
    card.mesh.visible = !hidden;
    this.scene.add(card.mesh);
    this.layout(false);
    if (card.slot) this.settle(card, 0);
  }

  removeGift(id) {
    const c = this.cards.get(id);
    if (!c) return;
    this.cards.delete(id);
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.material.map.dispose(); c.mesh.geometry.dispose(); }
    this.layout();
  }

  // 照片在螢幕上的位置，讓 HTML 的大照片可以飛進 3D 場景
  cardRect(id) {
    const c = this.cards.get(id);
    if (!c?.slot) return null;
    const { x, y, z, w } = c.slot;
    return this.project(new THREE.Vector3(x, y, z), w);
  }

  project(v, w) {
    const a = v.clone().project(this.camera);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const b = v.clone().addScaledVector(right, w).project(this.camera);
    return {
      x: (a.x + 1) / 2 * innerWidth,
      y: (1 - a.y) / 2 * innerHeight,
      w: (b.x - a.x) / 2 * innerWidth,
    };
  }

  showCard(id, visible = true) {
    const c = this.cards.get(id);
    if (!c) return;
    c.busy = false;
    if (!c.mesh) return;
    c.mesh.visible = visible;
    if (visible) this.settle(c, 0);
  }

  // 抽籤時所有照片繞著樹飛一圈再回來
  async swirl() {
    const list = [...this.cards.values()].filter((c) => c.mesh);
    await Promise.all(list.map((card, i) => {
      card.token = {};
      const { token, mesh } = card;
      card.busy = true;
      const start = mesh.position.clone();
      const a0 = Math.atan2(start.x, start.z);
      const r0 = Math.hypot(start.x, start.z);
      const a1 = (i / list.length) * Math.PI * 2;
      return this.tween(4.6, (k) => {
        if (card.token !== token) return;
        const lift = Math.sin(Math.PI * k) ** 0.6;
        const a = a0 + (a1 - a0) * lift + ease(k) * Math.PI * 6;
        const r = r0 + (5 - r0) * lift;
        mesh.position.set(Math.sin(a) * r, start.y + lift * (3 + 2.2 * Math.sin(i * 1.7)), Math.cos(a) * r);
        mesh.rotation.set(0, Math.sin(a) * 0.5 * lift, card.tilt);
      }, i * 0.015).then(() => { card.busy = false; });
    }));
    this.layout();
  }

  /* ---------- 樹上的祝福 ---------- */
  freeSpot() {
    // 共 64 個位置，優先選現在面向觀眾的空位
    if (!this.spots) {
      this.spots = Array.from({ length: 64 }, (_, i) => {
        const t = (i + 0.5) / 64;
        const y = TREE.base + 0.75 + (1 - Math.sqrt(1 - t * 0.93)) * 7.2;
        return { y, a: i * 2.39996, used: null };
      });
    }
    const facing = (s) => Math.sin(s.a) * Math.cos(this.tree.rotation.y) - Math.cos(s.a) * Math.sin(this.tree.rotation.y);
    const free = this.spots.filter((s) => !s.used);
    if (!free.length) return null;
    const front = free.filter((s) => facing(s) > 0.75);
    if (front.length) return front[Math.floor(Math.random() * front.length)];
    return free.sort((p, q) => facing(q) - facing(p))[0];
  }

  addWish(wish, { hidden = false } = {}) {
    if (this.tags.has(wish.id)) return;
    let spot = this.freeSpot();
    if (!spot) {
      this.removeWish(this.tags.keys().next().value);
      spot = this.freeSpot();
    }
    spot.used = wish.id;
    const holder = new THREE.Group();
    const r = surface(spot.y) + 0.5;
    holder.position.set(Math.cos(spot.a) * r, spot.y, Math.sin(spot.a) * r);
    holder.rotation.y = Math.PI / 2 - spot.a;
    const pivot = new THREE.Group();
    pivot.rotation.x = -0.4;   // 順著樹的斜面垂掛
    const tex = tagTexture(wish);
    const geo = new THREE.PlaneGeometry(1.02, 1.21);
    const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 }));
    front.position.y = -0.72;
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3), new THREE.MeshBasicMaterial({ color: C.ink }));
    string.position.y = -0.12;
    pivot.add(front, string);
    holder.add(pivot);
    holder.visible = !hidden;
    this.tree.add(holder);
    this.tags.set(wish.id, { holder, pivot, front, spot, tex, phase: rand(0, 6), kick: 0 });
  }

  removeWish(id) {
    const t = this.tags.get(id);
    if (!t) return;
    this.tags.delete(id);
    t.spot.used = null;
    this.tree.remove(t.holder);
    t.tex.dispose();
    t.front.geometry.dispose();
  }

  wishRect(id) {
    const t = this.tags.get(id);
    if (!t) return null;
    this.tree.updateMatrixWorld();
    return this.project(t.front.getWorldPosition(new THREE.Vector3()), 1.02);
  }

  showWish(id) {
    const t = this.tags.get(id);
    if (!t) return;
    t.holder.visible = true;
    t.kick = 0.5;
    this.tween(0.5, (k) => t.holder.scale.setScalar(0.7 + 0.3 * back(k)));
  }
}
