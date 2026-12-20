// 使用者頁的中英文文字。語言在 index.html 的 <head> 就先決定好（上次選的，否則看手機語言）。
const TEXT = {
  zh: {
    title: '聖誕節交換禮物｜登記禮物',
    hero: '期末聚餐，聖誕節交換禮物，台科崇德志工社',
    tabGift: '登記禮物',
    tabWish: '掛上祝福',
    closed: '交換已經開始，現在不能再登記或修改禮物。請看投影幕！',
    preview: '你選的禮物照片',
    photoHint: '先拍一張禮物的照片',
    photoBusy: '照片處理中…',
    photoBad: '這張照片打不開，請換一張，或直接用相機拍。',
    camera: '開相機',
    album: '選照片',
    giver: '送禮的人',
    giverHint: '你的名字',
    desc: '禮物的描述',
    descHint: '例如：冬天抱著就不想放開的毛毯',
    submit: '放到聖誕樹下',
    sending: '送出中…',
    save: '儲存修改',
    edit: '修改',
    cancel: '取消',
    addMore: '再幫別人登記一份',
    giftOf: '{name}的禮物',
    needPhoto: '還沒有禮物的照片。',
    needGiver: '請填送禮的人。',
    needDesc: '請寫一句禮物的描述。',
    locked: '現在不能送出，交換可能已經開始了。',
    failed: '沒有送出成功，請檢查網路後再按一次。',
    offline: '連不上活動主機，請重新整理頁面。',
    pickQuestion: '選一個問題，寫一張卡片',
    wishHint: '寫下你的答案',
    sign: '署名',
    hang: '掛到聖誕樹上',
    hung: '已掛上',
    needWish: '請先寫下你的答案。',
    longWish: '答案太長了，卡片寫不下，請縮短一點。',
    needSign: '請留下署名。',
    wishNext: '卡片飛上聖誕樹了，抬頭看投影幕！還可以再寫下一題。',
    wishAll: '三張卡片都飛上聖誕樹了，抬頭看投影幕！',
    got: '{to}收到{from}的禮物',
  },
  en: {
    title: 'Christmas Gift Exchange | Add your gift',
    hero: 'Year-End Party, Christmas Gift Exchange, NTUST Chongde Volunteer Club',
    tabGift: 'Add a gift',
    tabWish: 'Hang a card',
    closed: 'The exchange has started, so gifts can no longer be added or changed. Look up at the big screen!',
    preview: 'The gift photo you picked',
    photoHint: 'Start with a photo of your gift',
    photoBusy: 'Preparing your photo…',
    photoBad: 'That photo won’t open. Try another one, or take a new one with the camera.',
    camera: 'Camera',
    album: 'Photos',
    giver: 'Who is it from?',
    giverHint: 'Your name',
    desc: 'Describe the gift',
    descHint: 'e.g. A blanket you won’t want to let go of',
    submit: 'Put it under the tree',
    sending: 'Sending…',
    save: 'Save changes',
    edit: 'Edit',
    cancel: 'Cancel',
    addMore: 'Add a gift for someone else',
    giftOf: 'Gift from {name}',
    needPhoto: 'Add a photo of your gift first.',
    needGiver: 'Enter who the gift is from.',
    needDesc: 'Write a few words about the gift.',
    locked: 'This can’t be sent now. The exchange may have already started.',
    failed: 'That didn’t go through. Check your connection and try again.',
    offline: 'Can’t reach the event. Please reload the page.',
    pickQuestion: 'Pick a question and write a card',
    wishHint: 'Write your answer',
    sign: 'Your name',
    hang: 'Hang it on the tree',
    hung: 'On the tree',
    needWish: 'Write your answer first.',
    longWish: 'That’s too long to fit on the card. Please shorten it a little.',
    needSign: 'Sign your card with your name.',
    wishNext: 'Your card is flying to the tree. Look up at the big screen! You can answer another question too.',
    wishAll: 'All three cards are on the tree. Look up at the big screen!',
    got: '{to} received a gift from {from}',
  },
};

const root = document.documentElement;
export let lang = root.lang === 'en' ? 'en' : 'zh';
export const t = (key, vars = {}) => TEXT[lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k]);

// 記住元素用的是哪一句，切換語言時才能一起換掉（包括正在顯示的錯誤訊息）
const kept = new WeakMap();
export function put(el, key, vars) {
  if (key) el.dataset.t = key; else delete el.dataset.t;
  kept.set(el, vars);
  el.textContent = key ? t(key, vars) : '';
}

const listeners = [];
export const onLang = (fn) => listeners.push(fn);
export function apply() {
  root.lang = lang === 'en' ? 'en' : 'zh-Hant';
  document.title = t('title');
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t, kept.get(el));
  for (const attr of ['alt', 'placeholder']) {
    for (const el of document.querySelectorAll(`[data-t-${attr}]`)) el[attr] = t(el.getAttribute(`data-t-${attr}`));
  }
  const hero = document.querySelector('.hero');
  const src = lang === 'en' ? 'assets/hero-en.jpg' : 'assets/hero.jpg';
  if (hero.getAttribute('src') !== src) hero.src = src;
  for (const b of document.querySelectorAll('.lang button')) b.setAttribute('aria-pressed', b.value === lang);
  listeners.forEach((fn) => fn());
}
for (const b of document.querySelectorAll('.lang button')) {
  b.onclick = () => {
    lang = b.value;
    localStorage.setItem('lang', lang);
    apply();
  };
}
apply();
root.classList.add('ready');
