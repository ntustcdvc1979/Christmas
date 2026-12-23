import {
  connect, emulated, fs, paths, revealId, onAuthStateChanged,
  GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut,
} from './firebase.js';
import { questionOf } from './questions.js';
import { drawCircle, receiverOf, duplicateNames } from './draw.js';

const $ = (id) => document.getElementById(id);
const { auth, db } = connect('host');

let gifts = new Map();
let wishes = new Map();
let state = null;
let order = null;      // 完整配對，只有主持人讀得到，畫面上不會顯示避免爆雷
let screenInfo = null;
let busy = false;
let stops = [];

/* ---------- 登入 ---------- */
async function login(pick) {
  $('login-error').textContent = '';
  const p = new GoogleAuthProvider();
  if (pick) p.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, p);
  } catch (e) {
    if (['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
    console.error(e);
    $('login-error').textContent = e.code === 'auth/popup-blocked'
      ? '瀏覽器擋住了登入視窗，請允許彈出式視窗後再試一次。'
      : '登入沒有成功，請用 Chrome 或 Safari 開啟這一頁再試一次。';
  }
}
$('sign-in').onclick = () => login(false);
$('switch').onclick = () => login(true);
$('sign-out').onclick = () => signOut(auth);

// 模擬器專用，讓自動測試可以用假帳號登入
if (emulated) {
  window.fakeGoogle = (email) => signInWithCredential(auth, GoogleAuthProvider.credential(
    JSON.stringify({ sub: email, email, email_verified: true }),
  ));
}

onAuthStateChanged(auth, async (user) => {
  stops.forEach((f) => f());
  stops = [];
  $('app').hidden = true;
  $('login').hidden = false;
  $('sign-in').disabled = false;
  $('switch').hidden = true;
  $('sign-in').hidden = false;
  $('login-text').textContent = '用主持人的 Google 帳號登入，就能控制投影幕。';
  if (!user) return;
  try {
    await fs.getDoc(paths.hosts(db));   // 只有名單裡的人讀得到
  } catch (e) {
    $('sign-in').hidden = true;
    $('switch').hidden = false;
    $('login-text').textContent = e.code === 'permission-denied'
      ? `${user.email} 不在主持人名單裡。`
      : '連不上活動資料，請檢查網路後重新整理。';
    return;
  }
  $('login').hidden = true;
  $('app').hidden = false;
  $('email').textContent = user.email;
  listen();
});

/* ---------- 即時同步 ---------- */
function listen() {
  const lost = (e) => { console.error(e); $('stage-error').textContent = '和活動資料的連線中斷了，請重新整理。'; };
  const byTime = (c) => fs.query(c, fs.orderBy('createdAt'));
  const map = (s) => new Map(s.docs.map((d) => [d.id, d.data()]));
  stops = [
    fs.onSnapshot(byTime(paths.gifts(db)), (s) => { gifts = map(s); renderGifts(); render(); }, lost),
    fs.onSnapshot(byTime(paths.wishes(db)), (s) => { wishes = map(s); renderWishes(); }, lost),
    fs.onSnapshot(paths.state(db), (s) => { state = s.data() || null; renderGifts(); render(); renderTools(); }, lost),
    fs.onSnapshot(paths.draw(db), (s) => { order = s.data() || null; render(); }, lost),
    fs.onSnapshot(paths.screen(db), (s) => { screenInfo = s.data({ serverTimestamps: 'estimate' }) || null; renderTools(); }, lost),
  ];
  const timer = setInterval(renderTools, 15_000);
  stops.push(() => clearInterval(timer));
}

const phase = () => state?.phase || 'collect';
const nameOf = (id) => gifts.get(id)?.giver ?? '？';

/* ---------- 主要流程 ---------- */
function render() {
  const n = gifts.size;
  const p = phase();
  const main = $('main');
  let small = '';
  let now = '';
  let desc = '';
  main.disabled = busy;
  $('prev').hidden = true;
  $('redraw-line').hidden = p === 'collect';
  if (p === 'collect' || p === 'drawing') {
    const dup = duplicateNames([...gifts.values()].map((g) => g.giver));
    small = '正在收禮物';
    now = `${n} 份禮物準備好了`;
    if (n < 2) { desc = '至少要 2 份禮物才能開始。'; main.disabled = true; }
    if (dup.length) { desc = `有同名的禮物：${dup.join('、')}。請在下方改名或刪除，公布時才分得清楚是誰。`; main.disabled = true; }
    main.textContent = p === 'drawing' ? '配對中…' : '開始交換';
    if (p === 'drawing') main.disabled = busy;
    if (p === 'drawing' && !busy) { desc = '上次配對沒有完成，請再按一次。'; main.textContent = '重新配對'; }
  } else if (p === 'exchange') {
    const i = state.step;
    if (i < 0) {
      small = `${state.total} 份禮物已經配對完成`;
      now = '準備揭曉';
      main.textContent = '公布第一個';
    } else if (order?.round === state.round) {
      small = `第 ${i + 1} 份，共 ${state.total} 份`;
      now = `${nameOf(order.order[i])} 送給 ${nameOf(receiverOf(order.order, i))}`;
      desc = gifts.get(order.order[i])?.desc || '';
      main.textContent = i + 1 < state.total ? '下一個' : '看大家的圓圈';
      $('prev').hidden = i < 1;
    }
    if (order?.round !== state.round) main.disabled = true;
  } else {
    const tree = state.view === 'tree';
    small = '全部公布完畢';
    now = '聖誕快樂！';
    desc = tree ? '投影幕正在顯示聖誕樹。' : '投影幕正在顯示交換圓圈。';
    main.textContent = tree ? '再看一次圓圈' : '回到聖誕樹';
    $('prev').hidden = false;
  }
  $('now-small').textContent = small;
  $('now').textContent = now;
  $('now-desc').textContent = desc;
  $('prev').disabled = busy;
}

async function act(fn) {
  if (busy) return;
  busy = true;
  $('stage-error').textContent = '';
  render();
  try {
    await fn();
  } catch (e) {
    console.error(e);
    $('stage-error').textContent = '剛剛的動作沒有成功，請檢查網路後再按一次。';
  }
  busy = false;
  render();
}

const EMPTY = { phase: 'collect', step: -1, total: 0, round: '' };
const music = () => state?.music || { on: true, n: 0 };
const qr = () => state?.qr !== false;   // 沒設定過就是顯示

async function start() {
  // 先鎖住登記，再讀一次最新名單，避免有人在抽籤瞬間送出
  await fs.setDoc(paths.state(db), { ...EMPTY, phase: 'drawing', music: music(), qr: qr() });
  try {
    const snap = await fs.getDocsFromServer(paths.gifts(db));
    const names = snap.docs.map((d) => d.data().giver);
    if (snap.size < 2 || duplicateNames(names).length) {
      await fs.updateDoc(paths.state(db), { phase: 'collect' });
      return;
    }
    const ids = drawCircle(snap.docs.map((d) => d.id));
    const round = crypto.randomUUID();
    const b = fs.writeBatch(db);
    b.set(paths.draw(db), { order: ids, round });
    b.update(paths.state(db), { phase: 'exchange', step: -1, total: ids.length, round });
    await b.commit();
  } catch (e) {
    await fs.updateDoc(paths.state(db), { phase: 'collect' }).catch(() => {});
    throw e;
  }
}

async function next() {
  const { order: ids, round } = order;
  const i = state.step + 1;
  if (i >= state.total) { await fs.updateDoc(paths.state(db), { phase: 'done', view: 'circle' }); return; }
  const to = receiverOf(ids, i);
  const b = fs.writeBatch(db);
  b.set(fs.doc(paths.reveals(db), revealId(i)), {
    index: i, round, giftId: ids[i], giver: nameOf(ids[i]), receiver: nameOf(to), receiverGiftId: to,
  });
  b.update(paths.state(db), { step: i });
  await b.commit();
}

$('main').onclick = async () => {
  if (phase() === 'exchange') { act(next); return; }
  if (phase() === 'done') { act(() => fs.updateDoc(paths.state(db), { view: state.view === 'tree' ? 'circle' : 'tree' })); return; }
  if (phase() === 'drawing') { act(start); return; }
  if (await ask(`用這 ${gifts.size} 份禮物開始抽籤？\n開始後就不能再登記或修改禮物。`, '開始交換')) act(start);
};
$('prev').onclick = () => act(() => fs.updateDoc(paths.state(db), phase() === 'done' ? { phase: 'exchange', view: 'circle' } : { step: state.step - 1 }));

async function removeAll(refs) {
  for (let i = 0; i < refs.length; i += 400) {
    const b = fs.writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
}
async function reset() {
  await fs.setDoc(paths.state(db), { ...EMPTY, music: music(), qr: qr() });
  const old = await fs.getDocsFromServer(paths.reveals(db));
  await removeAll([paths.draw(db), ...old.docs.map((d) => d.ref)]);
}
$('redraw').onclick = async () => {
  if (await ask('清除這次的配對，重新開放登記？\n禮物和祝福都會保留。', '重新抽籤')) act(reset);
};
$('wipe').onclick = async () => {
  if (!await ask(`刪除全部 ${gifts.size} 份禮物和 ${wishes.size} 則祝福？\n刪除後無法復原。`, '全部刪除')) return;
  act(async () => {
    await reset();
    const all = await Promise.all([fs.getDocsFromServer(paths.gifts(db)), fs.getDocsFromServer(paths.wishes(db))]);
    await removeAll(all.flatMap((s) => s.docs.map((d) => d.ref)));
  });
};

/* ---------- 投影幕與音樂 ---------- */
const online = () => screenInfo?.seenAt && Date.now() - screenInfo.seenAt.toMillis() < 150_000;
const playing = () => (online() ? screenInfo.music : music().on);
function renderTools() {
  $('screen-status').textContent = online() ? '已連線' : '還沒開啟，或已經離線';
  $('music-status').textContent = !playing() ? '已關閉'
    : online() && screenInfo.blocked ? '請到投影幕上點一下畫面，音樂才會出聲'
      : online() ? '播放中' : '投影幕開啟後播放';
  $('music').textContent = playing() ? '關閉音樂' : '播放音樂';
  $('qr-status').textContent = !qr() ? '已隱藏'
    : phase() === 'collect' ? '顯示在投影幕上' : '交換時自動收起，重新抽籤後會再顯示';
  $('qr').textContent = qr() ? '隱藏 QR Code' : '顯示 QR Code';
}
$('qr').onclick = () => {
  const show = !qr();
  act(() => (state ? fs.updateDoc(paths.state(db), { qr: show }) : fs.setDoc(paths.state(db), { ...EMPTY, music: music(), qr: show })));
};
$('music').onclick = () => {
  const on = !playing();
  if (screenInfo) screenInfo.music = on;   // 立即反應，稍後以投影幕回報為準
  act(() => fs.setDoc(paths.state(db), {
    ...(state || EMPTY), music: { on, n: Date.now() },
  }));
  renderTools();
};

/* ---------- 名單 ---------- */
function button(text, label, fn) {
  const b = document.createElement('button');
  b.className = 'link';
  b.textContent = text;
  b.setAttribute('aria-label', label);
  b.onclick = fn;
  return b;
}
function item(title, text) {
  const li = document.createElement('li');
  const d = document.createElement('div');
  const b = document.createElement('b');
  b.textContent = title;
  const s = document.createElement('span');
  s.textContent = text;
  d.append(b, s);
  li.append(d);
  return li;
}
function renderGifts() {
  const editable = phase() === 'collect';
  const dup = new Set(duplicateNames([...gifts.values()].map((g) => g.giver)).map((x) => x.toLowerCase()));
  $('gift-count').textContent = gifts.size ? `${gifts.size} 份` : '';
  $('no-gifts').hidden = gifts.size > 0;
  $('gifts').replaceChildren(...[...gifts].map(([id, g]) => {
    const li = item(g.giver, g.desc);
    li.classList.toggle('dup', dup.has(g.giver.trim().toLowerCase()));
    const img = new Image();
    img.src = g.photo;
    img.alt = '';
    li.prepend(img);
    if (editable) {
      li.append(
        button('改名', `修改${g.giver}的名字`, async () => {
          const v = await ask('送禮的人要改成什麼名字？', '儲存', g.giver);
          if (v && v !== g.giver) act(() => fs.updateDoc(fs.doc(paths.gifts(db), id), { giver: v }));
        }),
        button('刪除', `刪除${g.giver}的禮物`, async () => {
          if (await ask(`刪除${g.giver}的禮物？`, '刪除')) act(() => fs.deleteDoc(fs.doc(paths.gifts(db), id)));
        }),
      );
    }
    return li;
  }));
}
function renderWishes() {
  $('wish-count').textContent = wishes.size ? `${wishes.size} 則` : '';
  $('no-wishes').hidden = wishes.size > 0;
  $('wishes').replaceChildren(...[...wishes].reverse().map(([id, w]) => {
    const li = item(w.name, w.text);
    const { text, color } = questionOf(w);
    if (text) {
      const tag = document.createElement('em');
      tag.textContent = text;
      tag.style.background = color;
      li.querySelector('b').after(tag);
    }
    li.append(button('刪除', `刪除${w.name}的祝福`, async () => {
      if (await ask(`刪除${w.name}的祝福？`, '刪除')) act(() => fs.deleteDoc(fs.doc(paths.wishes(db), id)));
    }));
    return li;
  }));
}

function ask(text, yes, value) {
  const d = $('ask');
  const input = $('ask-input');
  $('ask-text').textContent = text;
  $('ask-yes').textContent = yes;
  input.hidden = value === undefined;
  input.value = value ?? '';
  d.returnValue = 'no';
  // Enter 鍵要等於「確定」，而不是表單裡的第一顆按鈕
  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); d.close('yes'); } };
  d.showModal();
  (value === undefined ? $('ask-yes') : input).focus();
  return new Promise((done) => {
    d.onclose = () => {
      const ok = d.returnValue === 'yes';
      done(value === undefined ? ok : ok && input.value.trim());
    };
  });
}
renderTools();
