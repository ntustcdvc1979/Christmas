// 投影幕的 3D 場景：聖誕樹、下雪、樹下的禮物照片、樹上的祝福吊牌。
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { questionOf, weight } from './questions.js';

const C = {
  ink: 0x4a1c12, green: 0x3d8a4d, greenDark: 0x24572f, red: 0xd8281f, gold: 0xfbc740,
  cream: 0xfef3ea, peach: 0xfed7ac, snow: 0xf3f6ff, trunk: 0x8a5330,
};
const FONT = "'Huninn','PingFang TC','Microsoft JhengHei',sans-serif";
const TREE = { base: 2.5, top: 9.6, r: 3.35 };
const ORBIT = 0.07;   // 鏡頭自動環繞的速度，大約一分半一圈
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

/* ---------- 吊飾 ---------- */
// 把幾個上色的零件合成一個模型，數量多也不會拖慢畫面
function merge(parts) {
  const out = { position: [], normal: [], color: [] };
  const c = new THREE.Color();
  const push = (to, from) => { for (const v of from) to.push(v); };
  for (const [geo, color, [x = 0, y = 0, z = 0] = [], turn = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.rotateZ(turn).translate(x, y, z);
    c.set(color);
    push(out.position, g.attributes.position.array);
    push(out.normal, g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) out.color.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  for (const k in out) geo.setAttribute(k, new THREE.Float32BufferAttribute(out[k], 3));
  return geo;
}
// 有圓邊的薄片，正面朝 z
function slab(shape, depth, bevel = 0.03) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14,
  });
  return g.translate(0, 0, -depth / 2);
}
const disc = (r) => new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2);
function pill(w, h, r = Math.min(w, h) / 2 - 0.001) {
  const p = new THREE.Shape();
  p.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2);
  p.absarc(r - w / 2, h / 2 - r, r, Math.PI / 2, Math.PI);
  p.absarc(r - w / 2, r - h / 2, r, Math.PI, Math.PI * 1.5);
  p.absarc(w / 2 - r, r - h / 2, r, Math.PI * 1.5, Math.PI * 2);
  return p;
}
const dot = (r) => new THREE.SphereGeometry(r, 14, 10);
const STRING = [new THREE.CylinderGeometry(0.014, 0.014, 0.24, 6), C.ink, [0, -0.06]];

// 每種吊飾都以掛繩頂端為原點往下垂，共用模型和材質
function ornaments() {
  const paint = toon(0xffffff, { vertexColors: true });
  const maker = (geo, ...extra) => () => {
    const o = inked(geo, paint, true);
    for (const [g, m] of extra) o.add(inked(g, m, true));
    return o;
  };
  const bow = (y, color) => [
    [dot(0.085).scale(1.25, 0.8, 0.7), color, [-0.1, y, 0.06], 0.35],
    [dot(0.085).scale(1.25, 0.8, 0.7), color, [0.1, y, 0.06], -0.35],
    [dot(0.05), color, [0, y, 0.1]],
  ];

  const ball = (color) => merge([
    STRING, [new THREE.CylinderGeometry(0.06, 0.06, 0.08, 12), C.gold, [0, -0.17]],
    [new THREE.SphereGeometry(0.23, 24, 18), color, [0, -0.41]], [dot(0.05), 0xffffff, [-0.09, -0.31, 0.175]],
  ]);

  // 拐杖糖：紅白斜紋
  const path = new THREE.CurvePath();
  path.add(new THREE.LineCurve3(new THREE.Vector3(-0.2, -1.02, 0), new THREE.Vector3(-0.2, -0.36, 0)));
  path.add(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI * (1 - i / 12);
    return new THREE.Vector3(Math.cos(a) * 0.2, -0.36 + Math.sin(a) * 0.2, 0);
  })));
  path.add(new THREE.LineCurve3(new THREE.Vector3(0.2, -0.36, 0), new THREE.Vector3(0.2, -0.46, 0)));
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fffaf4';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#d8281f';
  for (const x of [-64, 0, 64]) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 32, 0); g.lineTo(x + 96, 64); g.lineTo(x + 64, 64); g.fill();
  }
  const stripes = new THREE.CanvasTexture(c);
  stripes.colorSpace = THREE.SRGBColorSpace;
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
  stripes.repeat.set(7, 1);
  const cane = maker(
    merge([STRING, [dot(0.075), 0xfffaf4, [-0.2, -1.02]], [dot(0.075), C.red, [0.2, -0.46]],
      ...bow(-0.62, 0x357c45).map(([q, col, [x, y, z]], i) => [q, col, [x - 0.2, y, z + 0.03], i ? (i === 1 ? -0.35 : 0) : 0.35])]),
    [new THREE.TubeGeometry(path, 60, 0.075, 12), toon(0xffffff, { map: stripes })],
  );

  // 聖誕襪
  const foot = new THREE.Shape();
  foot.moveTo(-0.17, -0.2);
  foot.lineTo(0.17, -0.2);
  foot.lineTo(0.17, -0.5);
  foot.quadraticCurveTo(0.19, -0.6, 0.32, -0.62);
  foot.bezierCurveTo(0.52, -0.64, 0.53, -0.92, 0.3, -0.92);
  foot.lineTo(0, -0.92);
  foot.quadraticCurveTo(-0.21, -0.92, -0.17, -0.66);
  foot.closePath();
  const sock = (main, trim) => merge([
    STRING, [slab(foot, 0.12, 0.05), main],
    [slab(pill(0.42, 0.15), 0.2, 0.04), 0xfffaf4, [0, -0.22]],
    [slab(pill(0.36, 0.06, 0.02), 0.14, 0.05), trim, [0, -0.46]],
    [slab(disc(0.115), 0.14, 0.05), trim, [0.34, -0.775]],
    [slab(disc(0.08), 0.14, 0.05), trim, [-0.06, -0.8]],
  ]);
  const socks = [maker(sock(C.red, 0x357c45)), maker(sock(0x4d7fc4, C.gold))];
  let pair = 0;

  // 薑餅人
  const dough = 0xc07a3e;
  const icing = 0xfffaf4;
  const ginger = maker(merge([
    STRING,
    [slab(disc(0.17), 0.1), dough, [0, -0.32]],
    [slab(pill(0.28, 0.4, 0.12), 0.1), dough, [0, -0.64]],
    [slab(pill(0.66, 0.15), 0.1), dough, [0, -0.57]],
    [slab(pill(0.15, 0.36), 0.1), dough, [-0.12, -0.88], -0.28],
    [slab(pill(0.15, 0.36), 0.1), dough, [0.12, -0.88], 0.28],
    [dot(0.026), C.ink, [-0.065, -0.29, 0.085]], [dot(0.026), C.ink, [0.065, -0.29, 0.085]],
    [new THREE.TorusGeometry(0.075, 0.014, 6, 14, Math.PI), icing, [0, -0.345, 0.085], Math.PI],
    [dot(0.034), C.red, [0, -0.56, 0.085]], [dot(0.034), 0x357c45, [0, -0.69, 0.085]],
    [slab(pill(0.03, 0.16), 0.11), icing, [-0.25, -0.57]], [slab(pill(0.03, 0.16), 0.11), icing, [0.25, -0.57]],
    [slab(pill(0.16, 0.03), 0.11), icing, [-0.15, -0.96], -0.28], [slab(pill(0.16, 0.03), 0.11), icing, [0.15, -0.96], 0.28],
  ]));

  // 鈴鐺
  const bell = maker(merge([
    STRING,
    [new THREE.LatheGeometry([[0, -0.74], [0.31, -0.74], [0.31, -0.69], [0.24, -0.58], [0.2, -0.42], [0.15, -0.27], [0.07, -0.19], [0, -0.18]]
      .map(([x, y]) => new THREE.Vector2(x, y)), 26), C.gold],
    [dot(0.08), 0xd9902a, [0, -0.76]],
    ...bow(-0.2, C.red).map(([q, col, [x, y, z], turn]) => [q, col, [x, y, z + 0.06], turn]),
  ]));

  // 雪花
  const bars = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 2;
    const at = (d, off = 0) => [Math.cos(a) * d - Math.sin(a) * off, -0.5 + Math.sin(a) * d + Math.cos(a) * off];
    bars.push([slab(pill(0.36, 0.055), 0.04, 0.015), 0xeaf4ff, at(0.18), a]);
    bars.push([slab(pill(0.16, 0.045), 0.04, 0.015), 0xeaf4ff, at(0.27, 0.05), a + 0.8]);
    bars.push([slab(pill(0.16, 0.045), 0.04, 0.015), 0xeaf4ff, at(0.27, -0.05), a - 0.8]);
  }
  const flakes = maker(merge([STRING, ...bars, [slab(disc(0.06), 0.06, 0.02), 0xa9d4f7, [0, -0.5]]]));

  return {
    cane, ginger, bell, flake: flakes, red: maker(ball(C.red)), gold: maker(ball(C.gold)), sock: () => socks[pair++ % 2](),
  };
}

function makeTree(bulbs, hung) {
  const tree = new THREE.Group();
  const trunk = inked(new THREE.CylinderGeometry(0.5, 0.66, 2.6, 20), toon(C.trunk));
  trunk.position.y = 1.2;
  tree.add(trunk);
  tree.userData.solid = [trunk];   // 會擋住後方東西的部分，點擊判斷用

  const layers = 6;
  for (let i = 0; i < layers; i++) {
    const t = i / layers;
    const r = TREE.r * (1 - t) * 1.04 + 0.12;
    const h = 2.35 - t * 0.5;
    const layer = inked(skirt(r, h, 11 - i, i * 0.9), toon(i % 2 ? C.green : 0x357c45, { side: THREE.DoubleSide }));
    layer.position.y = TREE.base + t * (TREE.top - TREE.base) * 0.94;
    tree.add(layer);
    tree.userData.solid.push(layer);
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

  // 吊飾：同一種不會掛在隔壁，越往上越小
  const makers = ornaments();
  const order = ['cane', 'red', 'sock', 'flake', 'ginger', 'gold', 'bell'];
  for (let i = 0; i < 42; i++) {
    const t = (i + 0.5) / 42;
    const y = TREE.base + 0.75 + t ** 1.2 * 5.7;
    const a = i * 2.39996 + 0.6;
    const r = surface(y) + 0.32;
    const hook = new THREE.Group();
    hook.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    hook.rotation.y = Math.PI / 2 - a;
    hook.scale.setScalar(1.2 * (1 - t * 0.35));
    const o = makers[order[i % order.length]]();
    o.rotation.x = -0.4;   // 順著樹的斜面垂掛
    hook.add(o);
    tree.add(hook);
    hung.push({ o, phase: i * 1.7 });
  }
  return tree;
}

// 中央隆起、尖角收薄的立體星星，從側面看也好看
function makeStar() {
  const rim = (grow, z) => Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = (i % 2 ? 0.47 : 0.98) + grow * (i % 2 ? 1 : 1.7);
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  });
  const shape = (grow) => {
    const edge = 0.09 + grow;
    const peak = 0.4 + grow;
    const front = rim(grow, edge);
    const back = rim(grow, -edge);
    const pos = [];
    for (let i = 0; i < 10; i++) {
      const n = (i + 1) % 10;
      pos.push(
        ...front[i], ...front[n], 0, 0, peak,
        ...back[n], ...back[i], 0, 0, -peak,
        ...front[i], ...back[i], ...front[n],
        ...front[n], ...back[i], ...back[n],
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  };
  const star = new THREE.Mesh(shape(0), toon(C.gold, { emissive: 0x8a5a00 }));
  star.add(new THREE.Mesh(shape(0.045), new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide })));
  return star;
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
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 環繞場景的星星，鏡頭轉動時夜空才會跟著移動
function stars() {
  const pos = [];
  for (let i = 0; i < 700; i++) {
    const a = rand(0, Math.PI * 2);
    const h = rand(0.02, 0.45);
    pos.push(Math.sin(a) * Math.cos(h) * 75, Math.sin(h) * 75, Math.cos(a) * Math.cos(h) * 75);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xfff6d8, size: 0.32, map: flake, transparent: true, opacity: 0.8, depthWrite: false,
  }));
}

function snow(count) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    pos.set([rand(-17, 17), rand(0, 17), rand(-17, 17)], i * 3);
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
// 禮物盒的包裝紙：[底色, 圖案, 緞帶]
const WRAPS = [
  ['#c4201a', '#e8584f', '#fbc740'], ['#2f7a41', '#58a468', '#d8281f'], ['#f7e3c8', '#e8584f', '#2f7a41'],
  ['#3f64b5', '#7d9be0', '#fef3ea'], ['#fbc740', '#fff0b8', '#c4201a'],
];
const hash = (id) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

function dots(g, w, h, color) {
  g.fillStyle = color;
  for (let y = 0; y < h + 30; y += 34) {
    for (let x = (y / 34) % 2 ? 17 : 0; x < w + 30; x += 34) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  }
}
// 盒子正面：包裝紙中間嵌著禮物的照片，不寫名字
async function giftTexture(gift, [paper, pattern]) {
  const c = document.createElement('canvas');
  c.width = c.height = 440;
  const g = c.getContext('2d');
  g.fillStyle = paper;
  g.fillRect(0, 0, 440, 440);
  dots(g, 440, 440, pattern);
  g.fillStyle = '#4a1c12';
  g.beginPath(); g.roundRect(36, 36, 368, 368, 26); g.fill();
  g.fillStyle = '#fffaf4';
  g.beginPath(); g.roundRect(42, 42, 356, 356, 21); g.fill();
  g.save();
  g.beginPath(); g.roundRect(54, 54, 332, 332, 12); g.clip();
  g.fillStyle = '#fed7ac';
  g.fillRect(54, 54, 332, 332);
  try {
    const img = new Image();
    img.src = gift.photo;
    await img.decode();
    const k = Math.min(img.width, img.height);
    g.drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 54, 54, 332, 332);
  } catch { /* 照片壞掉時保留底色 */ }
  g.restore();
  return texture(c);
}

// 寬度 1 的禮物盒，原點在盒身中心；所有禮物共用同一組幾何
const GIFT = {
  body: new THREE.BoxGeometry(1, 1, 0.8),
  face: new THREE.PlaneGeometry(1, 1),
  lid: new THREE.BoxGeometry(1.1, 0.2, 0.9),
  ribbonBack: new THREE.BoxGeometry(0.17, 1.01, 0.8),
  ribbonSide: new THREE.BoxGeometry(1.02, 1, 0.17),
  ribbonLid: new THREE.BoxGeometry(0.17, 0.22, 0.93),
  ribbonLidSide: new THREE.BoxGeometry(1.13, 0.22, 0.17),
  loop: new THREE.TorusGeometry(0.13, 0.05, 10, 20),
  knot: new THREE.SphereGeometry(0.085, 14, 10),
};
const paints = new Map();
const paint = (c) => paints.get(c) || paints.set(c, toon(c)).get(c);
function makeGift(tex, [paper, , ribbon]) {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z) => { const m = inked(geo, mat, true); m.position.set(x, y, z); g.add(m); return m; };
  const rib = paint(ribbon);
  add(GIFT.body, paint(paper), 0, 0, 0);
  const face = new THREE.Mesh(GIFT.face, new THREE.MeshBasicMaterial({ map: tex }));
  face.position.z = 0.403;
  g.add(face);
  g.add(new THREE.Mesh(GIFT.ribbonBack, rib).translateZ(-0.02), new THREE.Mesh(GIFT.ribbonSide, rib));
  add(GIFT.lid, paint(paper), 0, 0.57, 0);
  g.add(new THREE.Mesh(GIFT.ribbonLid, rib).translateY(0.575), new THREE.Mesh(GIFT.ribbonLidSide, rib).translateY(0.575));
  for (const k of [-1, 1]) {
    const loop = add(GIFT.loop, rib, k * 0.16, 0.79, 0);
    loop.rotation.z = k * 0.45;
    loop.scale.x = 1.35;
  }
  add(GIFT.knot, rib, 0, 0.73, 0);
  g.face = face;
  return g;
}
function tagTexture(wish) {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 380;
  const { color, short } = questionOf(wish);
  const g = c.getContext('2d');
  const shape = (i, color) => {
    g.fillStyle = color;
    g.beginPath(); g.roundRect(i, i, 320 - i * 2, 380 - i * 2, [110 - i, 110 - i, 34 - i, 34 - i]); g.fill();
  };
  shape(0, '#4a1c12');
  shape(9, color);
  g.fillStyle = '#fffaf4'; g.strokeStyle = '#4a1c12'; g.lineWidth = 7;
  g.beginPath(); g.arc(160, 42, 15, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#4a1c12';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (short) { g.font = `30px ${FONT}`; g.fillText(short, 160, 88); }
  let size = weight(wish.text) <= 10 ? 64 : 52;
  let lines;
  do {
    g.font = `${size}px ${FONT}`;
    lines = wrap(g, wish.text, 262);
    size -= 3;
  } while (size > 18 && (lines.length * size * 1.25 > 200
    || (size > 36 && lines.length > 1 && lines.at(-1).length < 2)));   // 不讓最後一行只剩一個字
  const lh = (size + 3) * 1.22;
  lines.forEach((l, i) => g.fillText(l, 160, 208 + (i - (lines.length - 1) / 2) * lh));
  g.fillStyle = '#8c1510';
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
    this.key = new THREE.DirectionalLight(0xfff1d6, 2.3);
    this.scene.add(this.key, stars());

    this.hung = [];
    this.tree = makeTree(this.bulbs, this.hung);
    this.scene.add(this.tree);
    this.star = makeStar();
    this.star.position.y = TREE.top + 0.95;
    this.tree.add(this.star);   // 固定在樹頂，鏡頭繞行時會跟樹一起轉
    // 光暈固定在星星後面，不跟著轉，避免穿過星星讓某個角突然變亮
    this.starGlow = glow(5, 0.8);
    this.starGlow.material.map = starlight;
    this.scene.add(this.starGlow);

    this.halo = glow(15, 0.5);
    this.scene.add(this.halo);

    // 雪地，以及環繞四周的山丘和小樹
    const ground = new THREE.Mesh(new THREE.SphereGeometry(60, 64, 32), toon(C.snow));
    ground.position.set(0, -60, 0);
    this.scene.add(ground);
    const tints = [0xb9c4ec, 0x8f9dd6, 0xaab6e6];
    const hills = [];
    for (let i = 0; i < 9; i++) {
      const a = ((i + rand(-0.15, 0.15)) / 9) * Math.PI * 2;
      const r = 15 + (i % 3) * 2;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 24), new THREE.MeshBasicMaterial({ color: tints[i % 3] }));
      hill.position.set(Math.sin(a) * 38, -r - 0.8 + (i % 3) * 0.5, Math.cos(a) * 38);
      hill.scale.set(1.35, 1, 1.35);
      hills.push({ p: hill.position, r });
      this.scene.add(hill);
    }
    // 小樹種在鏡頭軌道的外側，轉到哪裡都不會擋在聖誕樹前面
    for (let i = 0; i < 16; i++) {
      const a = ((i + rand(-0.25, 0.25)) / 16) * Math.PI * 2;
      const r = rand(28, 31);
      const p = smallPine(rand(1.3, 2.2));
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      // 站在山坡表面；沒有山坡的地方放在地平線附近
      const y = Math.max(-5.2, ...hills.map((h) => h.p.y + Math.sqrt(Math.max(0, h.r ** 2 - ((x - h.p.x) ** 2 + (z - h.p.z) ** 2) / 1.82))));
      p.position.set(x, y - 0.8, z);
      this.scene.add(p);
    }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.MeshBasicMaterial({
      map: warm, transparent: true, opacity: 0.6, depthWrite: false,
    }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.08, 0);
    this.scene.add(pool);

    // 還沒有人登記時，先擺幾個裝飾禮物盒
    this.decor = new THREE.Group();
    this.scene.add(this.decor);
    [[1.15, 0.95, C.red, C.gold], [1.3, 1, 0x357c45, C.red], [0.9, 0.75, C.gold, C.red], [1, 0.65, C.cream, 0x357c45],
      [0.95, 1.3, 0x357c45, C.gold], [0.9, 1.15, C.red, C.cream], [1, 1.15, 0x5670b8, C.cream],
      [1.2, 0.8, C.gold, 0x357c45], [1, 1.1, C.red, C.gold]].forEach(([bw, bh, a, b], i) => {
      const box = makeBox(bw, bh, a, b);
      const at = (i / 9) * Math.PI * 2 + 0.2;
      const r = 2.9 + (i % 2) * 0.7;
      box.position.set(Math.sin(at) * r, -(r * r) / 120, Math.cos(at) * r);
      box.rotation.y = at + 0.3;
      this.decor.add(box);
    });

    this.snow = snow(1100);
    this.scene.add(this.snow);

    this.lanes = [[]];     // 禮物圍著樹的順序，一層一個陣列；第二層的空位是 null
    this.start = 0;        // 第一個禮物的方位
    this.azimuth = 0;      // 鏡頭繞著樹的水平角度
    this.spin = ORBIT;     // 目前轉速，放開後會慢慢回到自動環繞
    this.control(canvas);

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
    if (!this.drag) {
      this.spin += (ORBIT - this.spin) * Math.min(1, dt * 1.1);
      this.azimuth += this.spin * dt;
    }
    // 只有水平環繞，高度固定；樹和禮物都不動，是鏡頭在走
    const a = this.azimuth;
    const sx = Math.sin(a);
    const cz = Math.cos(a);
    this.camera.position.set(sx * this.dist, 5.1 + Math.sin(t * 0.17) * 0.15, cz * this.dist);
    this.camera.lookAt(0, 4.95, 0);
    this.key.position.set(cz * -5 + sx * 9, 10, sx * 5 + cz * 9);
    this.halo.position.set(sx * -3.5, 4.4, cz * -3.5);
    this.starGlow.position.set(sx * -1.2, TREE.top + 0.95, cz * -1.2);
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.3);
    this.starGlow.scale.setScalar(4.7 + 0.6 * pulse);
    this.starGlow.material.opacity = 0.65 + 0.25 * pulse;
    for (const b of this.bulbs) {
      const k = 0.55 + 0.45 * Math.sin(t * 1.9 + b.phase);
      b.glow.material.opacity = 0.25 + 0.6 * k;
      b.mat.color.setRGB(1, 0.72 + 0.24 * k, 0.35 + 0.4 * k);
    }
    for (const { o, phase } of this.hung) o.rotation.z = Math.sin(t * 1.2 + phase) * 0.05;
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

  /* ---------- 拖曳與點擊 ---------- */
  control(canvas) {
    const ray = new THREE.Raycaster();
    const pick = (e) => {
      ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), this.camera);
      const list = [];
      for (const [id, c] of this.cards) if (c.mesh?.visible) list.push(Object.assign(c.mesh, { pick: { kind: 'gift', id } }));
      for (const [id, c] of this.tags) if (c.holder.visible) list.push(Object.assign(c.front, { pick: { kind: 'wish', id } }));
      const hit = ray.intersectObjects(list, true)[0];
      if (!hit) return null;
      // 被樹擋住、看不到的東西不能點
      const wall = ray.intersectObjects(this.tree.userData.solid, true)[0];
      if (wall && wall.distance < hit.distance - 0.6) return null;
      let o = hit.object;
      while (o && !o.pick) o = o.parent;
      return o?.pick ?? null;
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button) return;
      this.drag = { x: e.clientX, x0: e.clientX, y0: e.clientY, at: performance.now(), moved: false };
      this.spin = 0;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d) {
        if (e.pointerType === 'mouse') canvas.style.cursor = pick(e) ? 'pointer' : 'grab';
        return;
      }
      if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) return;
      d.moved = true;
      canvas.style.cursor = 'grabbing';
      const now = performance.now();
      const turn = ((d.x - e.clientX) / innerWidth) * 6;
      this.azimuth += turn;
      this.spin = Math.max(-4, Math.min(4, turn / Math.max(0.008, (now - d.at) / 1000)));
      Object.assign(d, { x: e.clientX, at: now });
    });
    const end = (e) => {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      canvas.style.cursor = 'grab';
      if (performance.now() - d.at > 120) this.spin = 0;   // 停住才放開就不甩動
      this.tapped = !d.moved && e.type === 'pointerup';
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    // 觸控在放開後還會補一個 click，所以等 click 才打開，大圖才不會馬上被同一下關掉
    canvas.addEventListener('click', (e) => {
      const hit = this.tapped && pick(e);
      this.tapped = false;
      if (hit) this.onPick?.(hit);
    });
  }

  tween(dur, fn, delay = 0) {
    return new Promise((done) => { this.tweens.add({ t: 0, dur, delay, fn, done }); });
  }

  /* ---------- 樹下的照片 ---------- */
  // 禮物圍著樹擺一圈，放不下時疊第二層，上層放在下層兩個盒子之間
  plan(n) {
    let best = null;
    for (const rows of [1, 2]) {
      const per = Math.max(1, Math.ceil(n / rows));
      const w = Math.min(1.45, (2 * Math.PI * 5.5) / per / 1.2, 2.75 / (1.45 + (rows - 1) * 1.17));
      if (!best || w > best.w * 1.15) best = { rows, per, w };
    }
    return best;
  }

  flat() {
    const [low, high = []] = this.lanes;
    return low.flatMap((id, i) => [id, high[i]]).filter(Boolean);
  }

  stack(rows) {
    if (rows === this.lanes.length) return;
    const all = this.flat();
    if (rows === 1) { this.lanes = [all]; return; }
    const low = all.filter((_, i) => i % 2 === 0);
    this.lanes = [low, low.map((_, i) => all[i * 2 + 1] ?? null)];
  }

  // 新禮物插進鏡頭正前方的位置，大家才看得到它落在哪裡
  place(id) {
    const all = this.flat();
    if (all.includes(id) || !this.cards.has(id)) return;
    this.stack(this.plan(all.length + 1).rows);
    const [low, high] = this.lanes;
    const turn = (v) => ((v % 1) + 1) % 1;
    const facing = turn((this.azimuth + 0.06 - this.start) / (Math.PI * 2));
    const hole = high ? high.indexOf(null) : -1;
    const up = hole >= 0 ? 0.5 : 0;
    const per = low.length + (up ? 0 : 1);
    const i = (Math.round(facing * per - up) + per) % per;
    if (up) {
      high.splice(hole, 1);
      high.splice(i, 0, id);
    } else {
      low.splice(i, 0, id);
      high?.splice(i, 0, null);
    }
    // 微調整圈的起點，讓新禮物剛好對準鏡頭
    this.start += (turn(facing - (i + up) / per + 0.5) - 0.5) * Math.PI * 2;
    this.layout();
  }

  layout(animate = true) {
    const n = this.flat().length;
    this.decor.visible = !n;
    if (!n) return;
    const { rows, w } = this.plan(n);
    this.stack(rows);
    const per = this.lanes[0].length;
    const radius = Math.max(3.7, Math.min(5.5, (per * w * 1.5) / (2 * Math.PI)));
    this.lanes.forEach((lane, row) => lane.forEach((id, i) => {
      const card = id && this.cards.get(id);
      if (!card) return;
      const a = this.start + ((i + row * 0.5) / per) * Math.PI * 2;
      card.slot = {
        a, w, x: Math.sin(a) * radius, z: Math.cos(a) * radius, radius,
        y: -(radius * radius) / 120 + w * (0.5 + row * 1.17),
      };
      if (!card.busy && card.mesh) this.settle(card, animate ? 0.7 : 0);
    }));
  }

  settle(card, dur) {
    const { mesh, slot } = card;
    const from = { p: mesh.position.clone(), s: mesh.scale.x, r: mesh.rotation.clone() };
    const token = card.token = {};
    // 沿著圓弧走最短的方向，不會穿過樹幹
    const short = (v) => Math.atan2(Math.sin(v), Math.cos(v));
    const a0 = Math.atan2(from.p.x, from.p.z);
    const r0 = Math.hypot(from.p.x, from.p.z) || slot.radius;
    const sweep = short(slot.a - a0);
    const spin = short(slot.a + card.turn - from.r.y);
    const put = (k) => {
      if (card.token !== token) return;
      const e = ease(k);
      const a = a0 + sweep * e;
      const r = r0 + (slot.radius - r0) * e;
      mesh.position.set(Math.sin(a) * r, from.p.y + (slot.y - from.p.y) * e, Math.cos(a) * r);
      mesh.scale.setScalar(from.s + (slot.w - from.s) * e);
      mesh.rotation.set(0, from.r.y + spin * e, 0);
    };
    if (!dur) { put(1); return Promise.resolve(); }
    return this.tween(dur, put);
  }

  async setGift(gift, { hidden = false } = {}) {
    let card = this.cards.get(gift.id);
    if (!card) {
      card = { turn: rand(-0.1, 0.1), busy: hidden };
      this.cards.set(gift.id, card);
      if (!hidden) { this.lanes = [[...this.flat(), gift.id]]; this.layout(false); }
    }
    card.want = (card.want || 0) + 1;
    const turn = card.want;
    const wrapping = WRAPS[hash(gift.id) % WRAPS.length];
    const tex = await giftTexture(gift, wrapping);
    if (card.want !== turn || this.cards.get(gift.id) !== card) { tex.dispose(); return; }
    if (card.mesh) {
      card.mesh.face.material.map.dispose();
      card.mesh.face.material.map = tex;
      return;
    }
    card.mesh = makeGift(tex, wrapping);
    card.mesh.visible = !hidden;
    this.scene.add(card.mesh);
    if (card.slot && !card.busy) this.settle(card, 0);
  }

  removeGift(id) {
    const c = this.cards.get(id);
    if (!c) return;
    this.cards.delete(id);
    this.lanes = [this.flat().filter((x) => x !== id)];
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.face.material.map.dispose(); c.mesh.face.material.dispose(); }
    this.layout();
  }

  // 照片在螢幕上的位置，讓 HTML 的大照片可以飛進 3D 場景
  cardRect(id) {
    this.place(id);
    const c = this.cards.get(id);
    if (!c?.slot) return null;
    const { x, y, z, w, a } = c.slot;
    return this.project(new THREE.Vector3(x + Math.sin(a) * w * 0.4, y, z + Math.cos(a) * w * 0.4), w);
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

  showCard(id) {
    this.place(id);
    const c = this.cards.get(id);
    if (!c) return;
    c.busy = false;
    if (!c.mesh) return;
    c.mesh.visible = true;
    this.settle(c, 0);
    const { token } = c;
    this.tween(0.45, (k) => { if (c.token === token) c.mesh.scale.setScalar(c.slot.w * (0.75 + 0.25 * back(k))); });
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
        const r = r0 + (6.4 - r0) * lift;
        mesh.position.set(Math.sin(a) * r, start.y + lift * (3 + 2.2 * Math.sin(i * 1.7)), Math.cos(a) * r);
        mesh.rotation.set(0, a, 0);
      }, i * 0.015).then(() => { card.busy = false; });
    }));
    this.layout();
  }

  /* ---------- 樹上的祝福 ---------- */
  freeSpot(facingOnly) {
    // 共 64 個位置，優先選現在面向觀眾的空位
    if (!this.spots) {
      this.spots = Array.from({ length: 64 }, (_, i) => {
        const t = (i + 0.5) / 64;
        const y = TREE.base + 0.75 + (1 - Math.sqrt(1 - t * 0.93)) * 7.2;
        return { y, a: i * 2.39996, used: null };
      });
    }
    const facing = (s) => Math.cos(s.a) * Math.sin(this.azimuth) + Math.sin(s.a) * Math.cos(this.azimuth);
    const free = this.spots.filter((s) => !s.used);
    if (!free.length) return null;
    // 一開始就有的卡片平均掛滿整棵樹，轉到背面也看得到
    if (!facingOnly) return free[Math.floor(Math.random() * free.length)];
    const front = free.filter((s) => facing(s) > 0.75);
    if (front.length) return front[Math.floor(Math.random() * front.length)];
    return free.sort((p, q) => facing(q) - facing(p))[0];
  }

  addWish(wish, { hidden = false } = {}) {
    if (this.tags.has(wish.id)) return;
    let spot = this.freeSpot(hidden);
    if (!spot) {
      this.removeWish(this.tags.keys().next().value);
      spot = this.freeSpot(hidden);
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
