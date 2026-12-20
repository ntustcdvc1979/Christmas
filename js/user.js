import { guest, fs, paths } from './firebase.js';
import { shrink } from './photo.js';
import { QUESTIONS } from './questions.js';

const $ = (id) => document.getElementById(id);
const ready = guest();
let photo = null;
let editing = null;     // 正在修改的禮物 id
let adding = false;     // 幫別人多登記一份
let open = true;        // 主持人是否還在收禮物
let mine = new Map();
let justAdded = null;

/* ---------- 分頁 ---------- */
const tabs = ['gift', 'wish'];
function show(name) {
  for (const t of tabs) {
    $(`tab-${t}`).setAttribute('aria-selected', t === name);
    $(`tab-${t}`).tabIndex = t === name ? 0 : -1;
    $(`pane-${t}`).hidden = t !== name;
  }
}
for (const t of tabs) {
  $(`tab-${t}`).onclick = () => show(t);
  $(`tab-${t}`).onkeydown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = tabs[1 - tabs.indexOf(t)];
    show(next);
    $(`tab-${next}`).focus();
  };
}
show('gift');

/* ---------- 照片 ---------- */
function setPhoto(src) {
  photo = src;
  $('preview').hidden = !src;
  if (src) $('preview').src = src;
  $('photo-hint').hidden = !!src;
}
for (const id of ['camera', 'album']) {
  $(id).onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    $('gift-error').textContent = '';
    $('photo-hint').textContent = '照片處理中…';
    try {
      setPhoto(await shrink(file));
    } catch {
      $('gift-error').textContent = '這張照片打不開，請換一張，或直接用相機拍。';
    }
    $('photo-hint').textContent = '先拍一張禮物的照片';
  };
}

/* ---------- 畫面 ---------- */
function polaroid(g) {
  const el = document.createElement('div');
  el.className = 'polaroid card';
  const img = new Image();
  img.src = g.photo;
  img.alt = `${g.giver}的禮物`;
  const p = document.createElement('p');
  p.textContent = g.giver;
  const small = document.createElement('small');
  small.textContent = g.desc;
  p.append(small);
  el.append(img, p);
  return el;
}

function render() {
  const list = $('mine');
  list.replaceChildren();
  for (const [id, g] of mine) {
    if (id === editing) continue;
    const el = polaroid(g);
    if (id === justAdded) el.classList.add('new');
    if (open) {
      const row = document.createElement('div');
      row.className = 'row';
      const b = document.createElement('button');
      b.className = 'link';
      b.textContent = '修改';
      b.onclick = () => startEdit(id);
      row.append(b);
      el.append(row);
    }
    list.append(el);
  }
  justAdded = null;
  const form = open && (!mine.size || adding || !!editing);
  $('gift-form').hidden = !form;
  $('add-more').hidden = !open || form;
  $('cancel-edit').hidden = !(adding || editing);
  $('closed').hidden = open;
  $('gift-submit').textContent = editing ? '儲存修改' : '放到聖誕樹下';
}

function startEdit(id) {
  const g = mine.get(id);
  editing = id;
  adding = false;
  setPhoto(g.photo);
  $('giver').value = g.giver;
  $('desc').value = g.desc;
  render();
  $('gift-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function resetForm() {
  editing = null;
  adding = false;
  setPhoto(null);
  $('gift-form').reset();
  $('gift-error').textContent = '';
}
$('add-more').onclick = () => { resetForm(); adding = true; render(); $('giver').focus(); };
$('cancel-edit').onclick = () => { resetForm(); render(); };

/* ---------- 送出 ---------- */
const explain = (e) => (e.code === 'permission-denied'
  ? '現在不能送出，交換可能已經開始了。'
  : '沒有送出成功，請檢查網路後再按一次。');

$('gift-form').onsubmit = async (e) => {
  e.preventDefault();
  const err = $('gift-error');
  const giver = $('giver').value.trim();
  const desc = $('desc').value.trim();
  if (!photo) { err.textContent = '還沒有禮物的照片。'; $('photo-box').scrollIntoView({ block: 'center' }); return; }
  if (!giver) { err.textContent = '請填送禮的人。'; $('giver').focus(); return; }
  if (!desc) { err.textContent = '請寫一句禮物的描述。'; $('desc').focus(); return; }
  err.textContent = '';
  const btn = $('gift-submit');
  btn.disabled = true;
  btn.textContent = '送出中…';
  try {
    const { db, uid } = await ready;
    if (editing) {
      await fs.updateDoc(fs.doc(paths.gifts(db), editing), { giver, desc, photo });
    } else {
      const ref = fs.doc(paths.gifts(db));
      justAdded = ref.id;
      await fs.setDoc(ref, { giver, desc, photo, ownerUid: uid, createdAt: fs.serverTimestamp() });
      localStorage.setItem('name', giver);
      if (!$('wisher').value) $('wisher').value = giver;
    }
    resetForm();
  } catch (ex) {
    console.error(ex);
    err.textContent = explain(ex);
  }
  btn.disabled = false;
  render();
};

$('wisher').value = localStorage.getItem('name') || '';

/* ---------- 祝福卡片：一個問題、一個答案、一張卡片 ---------- */
let q = 0;
const answered = new Set();
QUESTIONS.forEach((item, i) => {
  const label = document.createElement('label');
  label.className = 'question';
  label.style.setProperty('--q', item.color);
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'question';
  radio.value = i;
  radio.onchange = () => pick(i);
  const text = document.createElement('span');
  text.textContent = item.text;
  label.append(radio, text, document.createElement('small'));
  $('questions').append(label);
});
function pick(i) {
  q = i;
  $('questions').querySelectorAll('input')[i].checked = true;
  $('tag').style.setProperty('--q', QUESTIONS[i].color);
  $('wish-label').textContent = QUESTIONS[i].text;
}
function markAnswered() {
  $('questions').querySelectorAll('small').forEach((el, i) => { el.textContent = answered.has(i) ? '已掛上' : ''; });
}
pick(0);

$('wish-form').onsubmit = async (e) => {
  e.preventDefault();
  const err = $('wish-error');
  const text = $('wish').value.trim().replace(/\n{2,}/g, '\n');
  const name = $('wisher').value.trim();
  if (!text) { err.textContent = '請先寫下你的答案。'; $('wish').focus(); return; }
  if (!name) { err.textContent = '請留下署名。'; $('wisher').focus(); return; }
  err.textContent = '';
  $('wish-done').textContent = '';
  const btn = $('wish-submit');
  btn.disabled = true;
  try {
    const { db, uid } = await ready;
    await fs.addDoc(paths.wishes(db), { name, text, q, ownerUid: uid, createdAt: fs.serverTimestamp() });
    const tag = document.querySelector('.tag');
    tag.classList.add('flying');
    await new Promise((r) => { setTimeout(r, 950); });
    $('wish').value = '';
    tag.classList.remove('flying');
    answered.add(q);
    markAnswered();
    const next = QUESTIONS.findIndex((_, i) => !answered.has(i));
    $('wish-done').textContent = next < 0
      ? '三張卡片都飛上聖誕樹了，抬頭看投影幕！'
      : '卡片飛上聖誕樹了，抬頭看投影幕！還可以再寫下一題。';
    if (next >= 0) pick(next);
  } catch (ex) {
    console.error(ex);
    err.textContent = '沒有送出成功，請檢查網路後再按一次。';
  }
  btn.disabled = false;
};

/* ---------- 即時同步 ---------- */
let round = null;
let reveals = [];
const cards = new Map();
async function loadCard(id) {
  const { db } = await ready;
  const g = await fs.getDoc(fs.doc(paths.gifts(db), id));
  if (!g.exists() || cards.has(id)) return;
  const el = polaroid(g.data());
  el.classList.remove('card');
  cards.set(id, el);
  renderResult();
}
let told = 0;
function renderResult() {
  const box = $('result');
  const got = reveals.filter((r) => r.round === round && mine.has(r.receiverGiftId));
  box.hidden = open || !got.length;
  // 收到禮物時切回禮物分頁，但不打斷正在寫祝福的人
  if (!box.hidden && got.length > told && !$('wish').value) show('gift');
  told = got.length;
  box.replaceChildren(...got.map((r) => {
    const el = document.createElement('div');
    el.className = 'result';
    const s = document.createElement('strong');
    s.textContent = `${r.receiver}收到${r.giver}的禮物`;
    el.append(s);
    if (cards.has(r.giftId)) el.append(cards.get(r.giftId));
    else loadCard(r.giftId);
    return el;
  }));
}

try {
  const { db, uid } = await ready;
  fs.onSnapshot(fs.query(paths.gifts(db), fs.where('ownerUid', '==', uid)), (snap) => {
    mine = new Map(snap.docs
      .map((d) => [d.id, d.data({ serverTimestamps: 'estimate' })])
      .sort((a, b) => a[1].createdAt - b[1].createdAt));
    if (editing && !mine.has(editing)) resetForm();
    render();
    renderResult();
  });
  fs.onSnapshot(fs.query(paths.wishes(db), fs.where('ownerUid', '==', uid)), (snap) => {
    answered.clear();
    snap.docs.forEach((d) => answered.add(d.data().q));
    markAnswered();
  });
  fs.onSnapshot(paths.state(db), (snap) => {
    const s = snap.data();
    open = !s || s.phase === 'collect';
    round = s?.round ?? null;
    if (!open && (editing || adding)) resetForm();
    render();
    renderResult();
  });
  fs.onSnapshot(paths.reveals(db), (snap) => {
    reveals = snap.docs.map((d) => d.data());
    renderResult();
  });
} catch (ex) {
  console.error(ex);
  $('gift-error').textContent = '連不上活動主機，請重新整理頁面。';
}
