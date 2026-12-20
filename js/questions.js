// 祝福卡片的三種問句。一張卡片只有一個問句和一個答案，q 是這裡的順序。
export const QUESTIONS = [
  { short: '進步', text: '今年我覺得自己有哪些進步的地方？', color: '#a9d4f7' },
  { short: '感恩', text: '今年有什麼事情最值得感恩？', color: '#ffd65c' },
  { short: '改進', text: '明年我想要改進的地方？', color: '#ffb1a6' },
];
// 舊資料沒有 q，就當成沒有問句的一般祝福
const PLAIN = { short: '', text: '', color: '#fffaf4' };
export const questionOf = (wish) => QUESTIONS[wish.q] ?? PLAIN;
