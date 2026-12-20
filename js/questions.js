// 祝福卡片的三種問句。一張卡片只有一個問句和一個答案，q 是這裡的順序。
export const QUESTIONS = [
  { short: '進步', text: '今年我覺得自己有哪些進步的地方？', en: 'How have I grown this year?', color: '#a9d4f7' },
  { short: '感恩', text: '今年有什麼事情最值得感恩？', en: 'What am I most grateful for this year?', color: '#ffd65c' },
  { short: '改進', text: '明年我想要改進的地方？', en: 'What do I want to improve next year?', color: '#ffb1a6' },
];
// 舊資料沒有 q，就當成沒有問句的一般祝福
const PLAIN = { short: '', text: '', color: '#fffaf4' };
export const questionOf = (wish) => QUESTIONS[wish.q] ?? PLAIN;
// 文字佔的寬度：中文字算 1，英數字算半個，用來判斷卡片放不放得下
export const weight = (text) => [...text].reduce((n, c) => n + (c.codePointAt(0) < 0x2e80 ? 0.5 : 1), 0);
