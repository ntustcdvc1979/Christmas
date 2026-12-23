import { guest, fs, paths } from './firebase.js';
import { MusicBox } from './music.js';
import { TreeScene } from './scene.js';
import { QUESTIONS, questionOf, weight } from './questions.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const u = () => Math.min(innerHeight, innerWidth * 0.5625) / 100;

await Promise.race([document.fonts.load('40px Huninn', '聖誕快樂'), wait(4000)]).catch(() => {});
const scene = new TreeScene($('scene'));

for (const item of QUESTIONS) {
  const li = document.createElement('li');
  li.textContent = item.text;
  li.style.setProperty('--q', item.color);
  $('legend').append(li);
}

/* ---------- 音樂 ---------- */
const music = new MusicBox(() => { drawMusic(); report(); });
let db = null;
let lastReport = '';
function drawMusic() {
  const b = $('music');
  b.textContent = music.blocked ? '點一下播放音樂' : music.wanted ? '關閉音樂' : '播放音樂';
  b.setAttribute('aria-pressed', music.wanted);
  $('controls').classList.toggle('ask', music.blocked);
}
function report(force) {
  if (!db) return;
  const now = `${music.wanted}${music.blocked}`;
  if (now === lastReport && !force) return;
  lastReport = now;
  fs.setDoc(paths.screen(db), { music: music.wanted, blocked: music.blocked, seenAt: fs.serverTimestamp() }).catch(console.error);
}
$('music').onclick = (e) => {
  e.stopPropagation();
  if (music.blocked) music.unlock(); else music.set(!music.wanted);
};
for (const ev of ['pointerdown', 'keydown']) {
  addEventListener(ev, (e) => { if (!e.target.closest?.('#music')) music.unlock(); }, { once: true });
}
drawMusic();

$('full').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
};
let idle;
function awake() {
  document.body.classList.remove('idle');
  clearTimeout(idle);
  idle = setTimeout(() => document.body.classList.add('idle'), 3000);
}
addEventListener('pointermove', awake);
awake();

/* ---------- 小元件 ---------- */
const BOX = `<svg class="box" viewBox="0 0 200 200"><g stroke="#4a1c12" stroke-width="5" stroke-linejoin="round">
  <path fill="#357c45" d="M28 84h144v104a6 6 0 0 1-6 6H34a6 6 0 0 1-6-6z"/><path fill="#d8281f" d="M84 84h32v110H84z"/>
  <g class="lid"><path fill="#3d8a4d" d="M18 56h164a5 5 0 0 1 5 5v28H13V61a5 5 0 0 1 5-5z"/><path fill="#d8281f" d="M82 56h36v33H82z"/>
  <path fill="#e8463b" d="M96 54C78 18 42 6 36 24s24 32 60 32zM104 54c18-36 54-48 60-30s-24 32-60 32z"/><rect fill="#d8281f" x="86" y="36" width="28" height="24" rx="8"/></g></g></svg>`;
function html(s) { const t = document.createElement('template'); t.innerHTML = s; return t.content.firstElementChild; }
function polaroid(g, caption = true) {
  const el = document.createElement('div');
  el.className = 'polaroid big';
  const img = new Image();
  img.src = g.photo;
  img.alt = '';
  el.append(img);
  if (caption) {
    const p = document.createElement('p');
    p.textContent = g.giver;
    const s = document.createElement('small');
    s.textContent = g.desc;
    p.append(s);
    el.append(p);
  }
  return el;
}
function wishCard(w) {
  const el = html('<div class="wish"><em></em><p></p><span></span></div>');
  const [q, p, s] = el.children;
  const { text, color } = questionOf(w);
  el.style.setProperty('--q', color);
  q.textContent = text;
  p.textContent = w.text;
  p.classList.toggle('long', weight(w.text) > 24);
  p.classList.toggle('short', weight(w.text) <= 10);
  s.textContent = w.name;
  return el;
}
const play = (el, frames, opt) => el.animate(frames, { fill: 'both', ...opt }).finished.catch(() => {});

function burst(x, y, n = 26) {
  const colors = ['#fbc740', '#d8281f', '#fffaf4', '#3d8a4d'];
  for (let i = 0; i < n; i++) {
    const star = i % 2;
    const b = html(star
      ? '<svg class="bit" viewBox="0 0 24 24"><path d="m12 1 3.2 7 7.6.8-5.700 5.100 1.600 7.500L12 17.600 5.300 21.400l1.600-7.500L1.200 8.800l7.600-.8z"/></svg>'
      : '<svg class="bit" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>');
    b.setAttribute('fill', colors[i % 4]);
    $('fx').append(b);
    const a = Math.random() * 6.283;
    const d = (18 + Math.random() * 34) * u();
    play(b, [
      { transform: `translate(${x}px,${y}px) scale(.3)`, opacity: 1 },
      { transform: `translate(${x + Math.cos(a) * d}px,${y + Math.sin(a) * d}px) scale(1.3) rotate(160deg)`, opacity: 1, offset: 0.55, easing: 'ease-in' },
      { transform: `translate(${x + Math.cos(a) * d * 1.15}px,${y + Math.sin(a) * d + 22 * u()}px) scale(.7) rotate(300deg)`, opacity: 0 },
    ], { duration: 1300 + Math.random() * 700, easing: 'cubic-bezier(.1,.8,.3,1)' }).then(() => b.remove());
  }
}

// 讓元素的中心落在 (x, y)
const at = (el, x, y, s = 1, r = 0) => `translate(${x - el.offsetWidth / 2}px,${y - el.offsetHeight / 2}px) scale(${s}) rotate(${r}deg)`;

/* ---------- 登場排隊 ---------- */
const queue = [];
let running = false;
let phase = 'collect';
function enqueue(job) {
  queue.push(job);
  if (!running) pump();
}
async function pump() {
  running = true;
  while (queue.length) {
    while (viewing) await wait(200);   // 有人在看大圖時先等一下
    const job = queue.shift();
    try { await job(); } catch (e) { console.error(e); }
  }
  running = false;
}
// 很多人同時上傳時加快節奏
const hold = (ms) => wait(phase !== 'collect' ? 0 : queue.length > 8 ? ms * 0.15 : queue.length > 3 ? ms * 0.45 : ms);

async function giftArrives(id) {
  if (!gifts.has(id)) return;
  if (phase !== 'collect') { scene.showCard(id); return; }
  const x = innerWidth / 2;
  const y = innerHeight * 0.47;
  const box = html(BOX);
  $('fx').append(box);
  const size = { offsetWidth: 40 * u(), offsetHeight: 40 * u() };
  await play(box, [
    { transform: at(size, x, -30 * u(), 0.8, -18), easing: 'cubic-bezier(.5,0,.9,.6)' },
    { transform: at(size, x, y + 8 * u(), 1, 0), offset: 0.55 },
    { transform: at(size, x, y - 2 * u(), 1, 5), offset: 0.72 },
    { transform: at(size, x, y + 8 * u(), 1, 0), offset: 0.86 },
    { transform: at(size, x, y + 8 * u(), 1.06, 0) },
  ], { duration: 1150 });
  const g = gifts.get(id);
  if (!g) { box.remove(); return; }
  play(box.querySelector('.lid'), [{ transform: 'none' }, { transform: 'translate(70px,-130px) rotate(110deg)', opacity: 0 }], { duration: 600, easing: 'ease-out' });
  burst(x, y);
  music.sparkle();
  const card = polaroid(g);
  $('fx').append(card);
  await card.querySelector('img').decode().catch(() => {});
  play(box, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: 350 }).then(() => box.remove());
  await play(card, [{ transform: at(card, x, y + 8 * u(), 0.1, -20) }, { transform: at(card, x, y, 1, -3) }], { duration: 750, easing: 'cubic-bezier(.2,1.45,.4,1)' });
  await hold(3200);
  const r = scene.cardRect(id);
  if (r) {
    await play(card, [
      { transform: at(card, x, y, 1, -3) },
      { transform: at(card, (x + r.x) / 2, y - 6 * u(), 0.62, 10), offset: 0.45 },
      { transform: at(card, r.x, r.y, r.w / card.offsetWidth, 0) },
    ], { duration: 950, easing: 'ease-in-out' });
  }
  scene.showCard(id);
  card.remove();
}

async function wishArrives(id) {
  if (!wishes.has(id)) return;
  if (phase !== 'collect') { scene.showWish(id); return; }
  const w = wishes.get(id);
  const el = wishCard(w);
  $('fx').append(el);
  const x = innerWidth / 2;
  const y = innerHeight * 0.46;
  music.sparkle();
  await play(el, [
    { transform: at(el, x - 46 * u(), innerHeight + 40 * u(), 0.7, -26) },
    { transform: at(el, x + 14 * u(), y + 16 * u(), 0.9, 12), offset: 0.55 },
    { transform: at(el, x, y, 1, -2) },
  ], { duration: 1500, easing: 'ease-out' });
  await hold(3000);
  const r = scene.wishRect(id);
  if (r) {
    await play(el, [
      { transform: at(el, x, y, 1, -2) },
      { transform: at(el, r.x, r.y, r.w / el.offsetWidth, 0) },
    ], { duration: 900, easing: 'cubic-bezier(.5,0,.3,1)' });
    burst(r.x, r.y, 12);
  }
  scene.showWish(id);
  el.remove();
}

/* ---------- 公布 ---------- */
const gifts = new Map();
const wishes = new Map();
let reveals = new Map();
let state = null;
let run = 0;          // 主持人按太快時，讓前一段動畫自動作廢
let shown = '';

const isLong = (t) => t.length > 45;

async function playReveal(step) {
  const my = ++run;
  const alive = () => my === run;
  const r = reveals.get(step);
  const g = r && gifts.get(r.giftId);
  if (!g) { shown = ''; return; }
  $('banner').hidden = true;
  $('circle').hidden = true;
  const name = $('r-name');
  const photo = $('reveal-photo');
  const later = [$('r-giver'), $('r-desc'), $('r-to'), name];
  $('r-step').textContent = `第 ${step + 1} 份，共 ${state.total} 份`;
  $('r-giver').textContent = `${r.giver}準備的禮物`;
  $('r-desc').textContent = g.desc;
  $('r-desc').classList.toggle('long', isLong(g.desc));
  name.className = '';
  name.style.fontSize = '';
  name.textContent = '？';
  later.forEach((e) => e.classList.add('hold'));
  const box = html(BOX);
  photo.replaceChildren(box);
  $('reveal').hidden = false;

  await play(box, [
    { transform: 'translateY(-120%) rotate(-12deg)', easing: 'ease-in' },
    { transform: 'none', offset: 0.4 }, { transform: 'rotate(-5deg)', offset: 0.55 }, { transform: 'rotate(6deg)', offset: 0.7 },
    { transform: 'rotate(-6deg)', offset: 0.85 }, { transform: 'scale(1.08)' },
  ], { duration: 1500 });
  if (!alive()) return;
  const spot = photo.getBoundingClientRect();
  burst(spot.x + spot.width / 2, spot.y + spot.height / 2);
  music.sparkle();
  const card = polaroid(g, false);
  photo.replaceChildren(card);
  later.slice(0, 2).forEach((e) => e.classList.remove('hold'));
  await play(card, [{ transform: 'scale(.1) rotate(-25deg)' }, { transform: 'none' }], { duration: 750, easing: 'cubic-bezier(.2,1.45,.4,1)' });
  await wait(1500);
  if (!alive()) return;

  // 名字輪盤：只放還沒收到禮物的人，越轉越慢
  later.forEach((e) => e.classList.remove('hold'));
  const got = new Set([...reveals].filter(([i]) => i < step).map(([, v]) => v.receiverGiftId));
  const pool = [...gifts].filter(([id]) => !got.has(id) && id !== r.giftId).map(([, v]) => v.giver);
  const spins = pool.length > 1 ? 24 : 0;
  for (let i = 0; i < spins; i++) {
    name.textContent = pool[(i + step) % pool.length];
    fitName(name);
    music.tick();
    await wait(55 + 330 * (i / spins) ** 3);
    if (!alive()) return;
  }
  name.textContent = r.receiver;
  fitName(name);
  void name.offsetWidth;
  name.className = 'hit';
  const n = name.getBoundingClientRect();
  burst(n.x + n.width / 2, n.y + n.height / 2, 44);
  music.fanfare();
}
function fitName(el) {
  el.style.fontSize = '';
  const max = el.clientWidth;
  if (el.scrollWidth > max) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * (max / el.scrollWidth) * 0.98}px`;
}

/* ---------- 點擊查看 ---------- */
let viewing = null;
let closer;
async function openDetail({ kind, id }) {
  const data = (kind === 'gift' ? gifts : wishes).get(id);
  if (!data || viewing) return;
  viewing = { kind, id };
  const from = kind === 'gift' ? scene.cardRect(id) : scene.wishRect(id);
  const card = kind === 'gift' ? polaroid(data) : wishCard(data);
  if (kind === 'gift') {
    const r = [...reveals.values()].find((v) => v.giftId === id && (state?.phase === 'done' || v.index <= state?.step));
    if (r) {
      const to = document.createElement('strong');
      to.textContent = `送給 ${r.receiver}`;
      card.querySelector('p').append(to);
    }
  }
  $('detail-card').replaceChildren(card);
  $('detail').hidden = false;
  $('detail-close').focus({ preventScroll: true });
  clearTimeout(closer);
  closer = setTimeout(closeDetail, 25_000);   // 沒人關掉也會自動回到聖誕樹
  const b = card.getBoundingClientRect();
  if (from) {
    play(card, [
      { transform: `translate(${from.x - b.x - b.width / 2}px,${from.y - b.y - b.height / 2}px) scale(${from.w / b.width})` },
      { transform: 'none' },
    ], { duration: 480, easing: 'cubic-bezier(.2,1.2,.4,1)' });
  }
}
function closeDetail() {
  clearTimeout(closer);
  viewing = null;
  $('detail').hidden = true;
}
scene.onPick = openDetail;
$('detail').onclick = closeDetail;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && viewing) closeDetail(); });

function banner(text, small, low) {
  const b = $('banner');
  b.textContent = text;
  if (small) { const s = document.createElement('small'); s.textContent = small; b.append(s); }
  b.classList.toggle('low', !!low);
  b.hidden = false;
}

async function playStart() {
  const my = ++run;
  $('reveal').hidden = true;
  $('circle').hidden = true;
  banner('開始交換！', null, true);
  music.fanfare();
  await scene.swirl();
  if (my !== run) return;
  banner('配對完成', `${state.total} 份禮物，等主持人揭曉第一份`, true);
}

function showCircle() {
  run += 1;
  $('reveal').hidden = true;
  $('banner').hidden = true;
  const list = [...reveals].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
  const n = list.length;
  if (!n) return;
  $('circle').hidden = false;
  $('circle-count').textContent = `${n} 份禮物，全部找到新主人`;
  const W = innerWidth;
  const H = innerHeight;
  const size = Math.min(15 * u(), (2.5 * (W + H)) / 2 / n * 0.62);
  const rx = W / 2 - size * 0.9 - 3 * u();
  const ry = H / 2 - size * 0.85 - 2 * u();
  // 沿著橢圓等距擺放
  const N = 720;
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const a = (i / N) * Math.PI * 2 - Math.PI / 2;
    return [W / 2 + Math.cos(a) * rx, H / 2 + Math.sin(a) * ry];
  });
  const len = [0];
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const along = (d) => pts[len.findIndex((l) => l >= Math.min(d, len[N]))];
  const gap = len[N] / n;
  const ring = $('ring');
  ring.setAttribute('viewBox', `0 0 ${W} ${H}`);
  ring.style.setProperty('--w', `${Math.min(0.7 * u(), size * 0.07)}px`);
  let d = '';
  const nodes = $('nodes');
  nodes.replaceChildren();
  list.forEach((r, i) => {
    const [x, y] = along(i * gap);
    const el = document.createElement('div');
    el.className = 'node';
    el.style.cssText = `left:${x}px;top:${y}px;--s:${size}px;animation-delay:${i * 0.09}s`;
    const img = new Image();
    img.src = gifts.get(r.giftId)?.photo || '';
    img.alt = '';
    const s = document.createElement('span');
    s.textContent = r.giver;
    el.append(img, s);
    nodes.append(el);
    const from = i * gap + size * 0.6;
    const to = (i + 1) * gap - size * 0.78;
    if (to > from) {
      const steps = 24;
      for (let k = 0; k <= steps; k++) {
        const [px, py] = along(from + ((to - from) * k) / steps);
        d += `${k ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`;
      }
    }
  });
  // 每段箭頭各自一條 path，marker 才會出現在每一段的尾端
  ring.innerHTML = '<defs><marker id="tip" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 10 5 0 10z"/></marker></defs>'
    + d.split('M').filter(Boolean).map((p) => `<path d="M${p}" marker-end="url(#tip)"/>`).join('');
  // 同一輪只在第一次出現圓圈時放音效，來回切換不重播
  if (cheered !== state?.round) { cheered = state?.round; music.fanfare(); }
}
addEventListener('resize', () => { if (state?.phase === 'done' && view() !== 'tree') showCircle(); });

// 全部公布後可以在圓圈和聖誕樹之間切換。主持人按了以主持人為準，投影幕上也能自己切
let hostView = null;
let localView = null;
let cheered = null;
const view = () => localView ?? state?.view ?? 'circle';
$('view').onclick = (e) => {
  e.stopPropagation();
  localView = view() === 'tree' ? 'circle' : 'tree';
  update();
};

function update() {
  const s = state || { phase: 'collect', step: -1, total: 0, round: '' };
  phase = s.phase;
  document.body.dataset.phase = phase;
  document.body.classList.toggle('no-qr', s.qr === false);
  if (s.view !== hostView) { hostView = s.view; localView = null; }
  const tree = phase === 'done' && view() === 'tree';
  document.body.classList.toggle('tree-view', tree);
  $('view').hidden = phase !== 'done';
  $('view').textContent = tree ? '看交換圓圈' : '回到聖誕樹';
  const key = `${s.round}/${s.phase}/${s.step}/${tree}`;
  if (key === shown) return;
  if (phase === 'exchange' && s.step >= 0 && reveals.get(s.step)?.round !== s.round) return; // 等配對資料到
  if (phase === 'done' && [...reveals.values()].filter((r) => r.round === s.round).length < s.total) return;
  shown = key;
  closeDetail();
  if (phase === 'collect') {
    run += 1;
    for (const id of ['reveal', 'circle', 'banner']) $(id).hidden = true;
  } else if (phase === 'drawing') {
    run += 1;
  } else if (phase === 'exchange') {
    if (s.step < 0) playStart(); else playReveal(s.step);
  } else if (tree) {
    run += 1;
    for (const id of ['reveal', 'circle', 'banner']) $(id).hidden = true;
  } else showCircle();
}
/* ---------- 即時同步 ---------- */
function problem(text) { $('problem').textContent = text; $('problem').hidden = !text; }
addEventListener('offline', () => problem('網路斷線了，恢復後會自動接續。'));
addEventListener('online', () => problem(''));
const broken = (e) => { console.error(e); problem('連不上活動資料，請重新整理這個頁面。'); };

try {
  ({ db } = await guest());
  report(true);
  setInterval(() => report(true), 60_000);

  let firstGifts = true;
  const byTime = (c) => fs.query(c, fs.orderBy('createdAt'));
  const gotGifts = new Promise((done) => {
    fs.onSnapshot(byTime(paths.gifts(db)), (snap) => {
      for (const { type, doc } of snap.docChanges()) {
        const { id } = doc;
        if (type === 'removed') { if (viewing?.id === id) closeDetail(); gifts.delete(id); scene.removeGift(id); continue; }
        const g = doc.data();
        gifts.set(id, g);
        if (type === 'added' && !firstGifts) {
          scene.setGift({ id, ...g }, { hidden: true });
          enqueue(() => giftArrives(id));
        } else scene.setGift({ id, ...g });
      }
      firstGifts = false;
      $('count').textContent = gifts.size ? `樹下有 ${gifts.size} 份禮物` : '';
      done();
    }, broken);
  });

  let firstWishes = true;
  fs.onSnapshot(byTime(paths.wishes(db)), (snap) => {
    for (const { type, doc } of snap.docChanges()) {
      const { id } = doc;
      if (type === 'removed') { if (viewing?.id === id) closeDetail(); wishes.delete(id); scene.removeWish(id); continue; }
      if (type !== 'added') continue;
      wishes.set(id, doc.data());
      scene.addWish({ id, ...doc.data() }, { hidden: !firstWishes });
      if (!firstWishes) enqueue(() => wishArrives(id));
    }
    firstWishes = false;
  }, broken);

  await gotGifts;
  let command = null;
  let synced = false;   // 讀到主持人的設定後才開始更新畫面
  fs.onSnapshot(paths.reveals(db), (snap) => {
    reveals = new Map(snap.docs.map((d) => [d.data().index, d.data()]));
    if (synced) update();
  }, broken);
  fs.onSnapshot(paths.state(db), (snap) => {
    state = snap.data() || null;
    synced = true;
    // 主持人和投影幕都能開關音樂，以最後按的為準
    const m = state?.music;
    const stamp = m ? `${m.on}${m.n}` : null;
    if (m && stamp !== command) { command = stamp; if (music.wanted !== m.on) music.set(m.on); }
    update();
  }, broken);
} catch (e) { broken(e); }
