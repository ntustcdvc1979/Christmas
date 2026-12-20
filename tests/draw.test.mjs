import test from 'node:test';
import assert from 'node:assert/strict';
import { drawCircle, receiverOf, duplicateNames } from '../js/draw.js';
import { SONGS } from '../js/songs.js';

test('2 到 60 人都只形成一個圈，沒有人抽到自己', () => {
  for (let n = 2; n <= 60; n++) {
    for (let k = 0; k < 200; k++) {
      const ids = Array.from({ length: n }, (_, i) => `g${i}`);
      const order = drawCircle(ids);
      const to = new Map(order.map((g, i) => [g, receiverOf(order, i)]));
      const seen = new Set();
      let at = ids[0];
      while (!seen.has(at)) {
        assert.notEqual(to.get(at), at);
        seen.add(at);
        at = to.get(at);
      }
      assert.equal(at, ids[0]);
      assert.equal(seen.size, n);
    }
  }
});

test('4 個人的 6 種圈出現機率相同', () => {
  const count = {};
  for (let k = 0; k < 60000; k++) {
    const o = drawCircle(['a', 'b', 'c', 'd']);
    const i = o.indexOf('a');
    const key = [...o.slice(i), ...o.slice(0, i)].join('');
    count[key] = (count[key] || 0) + 1;
  }
  assert.equal(Object.keys(count).length, 6);
  for (const c of Object.values(count)) assert.ok(Math.abs(c - 10000) < 500, String(c));
});

test('少於 2 份或重複 id 會拒絕', () => {
  assert.throws(() => drawCircle(['a']));
  assert.throws(() => drawCircle(['a', 'a']));
});

test('找得出同名的人', () => {
  assert.deepEqual(duplicateNames(['小明', ' 小明', 'Amy', 'amy', '阿德']), ['小明', 'Amy']);
});

test('每首歌的旋律和伴奏長度一致，且是完整小節', () => {
  for (const s of SONGS) {
    const sum = (l) => l.reduce((a, x) => a + x.beats, 0);
    assert.equal(sum(s.melody), sum(s.chords), s.title);
    assert.equal(sum(s.melody) % s.meter, 0, s.title);
  }
});
