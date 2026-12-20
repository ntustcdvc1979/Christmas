import { guest, fs, paths } from './firebase.js';
import { shrink } from './photo.js';
import { QUESTIONS, weight } from './questions.js';
import { t, put, lang, onLang } from './i18n.js';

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
  for (const tab of tabs) {
    $(`tab-${tab}`).setAttribute('aria-selected', tab === name);
    $(`tab-${tab}`).tabIndex = tab === name ? 0 : -1;
    $(`pane-${tab}`).hidden = tab !== name;
  }
}
for (const tab of tabs) {
  $(`tab-${tab}`).onclick = () => show(tab);
  $(`tab-${tab}`).onkeydown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = tabs[1 - tabs.indexOf(tab)];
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
    put($('gift-error'));
    put($('photo-hint'), 'photoBusy');
    try {
      setPhoto(await shrink(file));
    } catch {
      put($('gift-error'), 'photoBad');
    }
    put($('photo-hint'), 'photoHint');
  };
}

/* ---------- 畫面 ---------- */
function polaroid(g) {
  const el = document.createElement('div');
  el.className = 'polaroid card';
  const img = new Image();
  img.src = g.photo;
  img.alt = t('giftOf', { name: g.giver });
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
      put(b, 'edit');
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
  put($('gift-submit'), editing ? 'save' : 'submit');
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
  put($('gift-error'));
}
$('add-more').onclick = () => { resetForm(); adding = true; render(); $('giver').focus(); };
$('cancel-edit').onclick = () => { resetForm(); render(); };

/* ---------- 送出 ---------- */
const explain = (e) => (e.code === 'permission-denied' ? 'locked' : 'failed');

$('gift-form').onsubmit = async (e) => {
  e.preventDefault();
  const err = $('gift-error');
  const giver = $('giver').value.trim();
  const desc = $('desc').value.trim();
  if (!photo) { put(err, 'needPhoto'); $('photo-box').scrollIntoView({ block: 'center' }); return; }
  if (!giver) { put(err, 'needGiver'); $('giver').focus(); return; }
  if (!desc) { put(err, 'needDesc'); $('desc').focus(); return; }
  put(err);
  const btn = $('gift-submit');
  btn.disabled = true;
  put(btn, 'sending');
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
    put(err, explain(ex));
  }
  btn.disabled = false;
  render();
};

$('wisher').value = localStorage.getItem('name') || '';

/* ---------- 祝福卡片：一個問題、一個答案、一張卡片 ---------- */
let q = 0;
const ask = (item) => (lang === 'en' ? item.en : item.text);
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
  label.append(radio, text, document.createElement('small'));
  $('questions').append(label);
});
function pick(i) {
  q = i;
  $('questions').querySelectorAll('input')[i].checked = true;
  $('tag').style.setProperty('--q', QUESTIONS[i].color);
  $('wish-label').textContent = ask(QUESTIONS[i]);
}
function markAnswered() {
  $('questions').querySelectorAll('small').forEach((el, i) => { put(el, answered.has(i) && 'hung'); });
}
function refresh() {
  $('questions').querySelectorAll('span').forEach((el, i) => { el.textContent = ask(QUESTIONS[i]); });
  pick(q);
  render();
  cards.forEach((el) => { el.querySelector('img').alt = t('giftOf', { name: el.dataset.giver }); });
  renderResult();
}
onLang(refresh);

$('wish-form').onsubmit = async (e) => {
  e.preventDefault();
  const err = $('wish-error');
  const text = $('wish').value.trim().replace(/\n{2,}/g, '\n');
  const name = $('wisher').value.trim();
  if (!text) { put(err, 'needWish'); $('wish').focus(); return; }
  if (weight(text) > 80) { put(err, 'longWish'); $('wish').focus(); return; }
  if (!name) { put(err, 'needSign'); $('wisher').focus(); return; }
  put(err);
  put($('wish-done'));
  const btn = $('wish-submit');
  btn.disabled = true;
  $('wish-form').inert = true;   // 卡片飛走前先不能換題或改字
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
    put($('wish-done'), next < 0 ? 'wishAll' : 'wishNext');
    if (next >= 0) pick(next);
  } catch (ex) {
    console.error(ex);
    put(err, 'failed');
  }
  $('wish-form').inert = false;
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
  el.dataset.giver = g.data().giver;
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
    put(s, 'got', { to: r.receiver, from: r.giver });
    el.append(s);
    if (cards.has(r.giftId)) el.append(cards.get(r.giftId));
    else loadCard(r.giftId);
    return el;
  }));
}

refresh();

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
  put($('gift-error'), 'offline');
}
