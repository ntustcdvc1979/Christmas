// 抽籤：把所有禮物洗牌後首尾相接，每份禮物送給「下一位」。
// 這樣一定只有一個大圈，而且兩個人以上就不可能抽到自己。
function randomBelow(n) {
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function drawCircle(ids) {
  if (new Set(ids).size !== ids.length) throw new Error('duplicate ids');
  if (ids.length < 2) throw new Error('need at least 2');
  return shuffle(ids);
}

export const receiverOf = (order, i) => order[(i + 1) % order.length];

// 同名的人在公布時會分不清楚是誰，所以開始前要先找出來。
export function duplicateNames(names) {
  const seen = new Map();
  for (const n of names) {
    const k = n.trim().toLowerCase();
    seen.set(k, [...(seen.get(k) || []), n.trim()]);
  }
  return [...seen.values()].filter((v) => v.length > 1).map((v) => v[0]);
}
