// 全部是公有領域的傳統聖誕歌。音符寫法：音名八度:拍數，R 是休止。
const parse = (s) => s.trim().split(/\s+/).map((t) => {
  const [n, b] = t.split(':');
  return { midi: n === 'R' ? null : midi(n), beats: Number(b) };
});
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(n) {
  const [, l, sharp, o] = n.match(/^([A-G])(#?)(\d)$/);
  return 12 * (Number(o) + 1) + SEMI[l] + (sharp ? 1 : 0);
}
const chords = (s) => s.trim().split(/\s+/).map((t) => {
  const [name, b] = t.split(':');
  return { name, beats: Number(b) };
});

export const SONGS = [
  {
    title: 'Jingle Bells', bpm: 176, meter: 4, key: 7,
    melody: parse(`
      G4:1 E5:1 D5:1 C5:1 G4:3 G4:.5 G4:.5 G4:1 E5:1 D5:1 C5:1 A4:4
      A4:1 F5:1 E5:1 D5:1 B4:4 G5:1 G5:1 F5:1 D5:1 E5:4
      G4:1 E5:1 D5:1 C5:1 G4:4 G4:1 E5:1 D5:1 C5:1 A4:3 A4:1
      A4:1 F5:1 E5:1 D5:1 G5:1 G5:1 G5:1 G5:1 A5:1 G5:1 F5:1 D5:1 C5:2 G5:2
      E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4
      F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2
      E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4
      F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:4`),
    chords: chords(`C:4 C:4 C:4 F:4 F:4 G:4 G:4 C:4 C:4 C:4 C:4 F:4 F:4 G:4 G:4 C:4
      C:4 C:4 C:4 C:4 F:4 C:4 D:4 G:4 C:4 C:4 C:4 C:4 F:4 C:4 G:4 C:4`),
  },
  {
    title: 'We Wish You a Merry Christmas', bpm: 150, meter: 3, key: 5,
    melody: parse(`
      R:2 G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1
      E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2
      G4:1 C5:1 C5:1 C5:1 B4:2 B4:1 C5:1 B4:1 A4:1 G4:2 D5:1
      E5:1 D5:1 C5:1 G5:1 G4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:2
      G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1
      E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:3`),
    chords: chords(`C:3 C:3 F:3 D:3 G:3 C:3 F:3 G:3 C:3
      C:3 G:3 D:3 G:3 C:3 C:3 G:3 C:3
      C:3 F:3 D:3 G:3 C:3 F:3 G:3 C:3`),
  },
  {
    title: 'Deck the Halls', bpm: 152, meter: 4, key: 5,
    melody: parse(`
      G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2
      G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2
      D5:1.5 E5:.5 F5:1 D5:1 E5:1.5 F5:.5 G5:1 D5:1 E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 B5:1 A5:1 G5:2
      G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5:1 D5:1 C5:2`),
    chords: chords(`C:4 C:4 G:2 C:2 G:2 C:2 C:4 C:4 G:2 C:2 G:2 C:2
      G:4 C:2 G:2 C:2 G:2 D:2 G:2 C:4 C:4 F:2 C:2 G:2 C:2`),
  },
  {
    title: 'Silent Night', bpm: 96, meter: 3, key: 10,
    melody: parse(`
      G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3
      A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3
      A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3
      D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1.5 G4:.5 E4:1 G4:1.5 F4:.5 D4:1 C4:6`),
    chords: chords(`C:12 G:6 C:6 F:6 C:6 F:6 C:6 G:6 C:6 C:3 G:3 C:6`),
  },
  {
    title: 'Joy to the World', bpm: 112, meter: 2, key: 2,
    melody: parse(`
      C6:1 B5:.75 A5:.25 G5:1.5 F5:.5 E5:1 D5:1 C5:1.5 G5:.5 A5:1.5 A5:.5 B5:1.5 B5:.5 C6:1.5
      C6:.5 C6:.5 B5:.5 A5:.5 G5:.5 G5:.75 F5:.25 E5:.5 C6:.5 C6:.5 B5:.5 A5:.5 G5:.5 G5:.75 F5:.25 E5:.5
      E5:.5 E5:.5 E5:.5 E5:.5 E5:.25 F5:.25 G5:1.5 F5:.25 E5:.25 D5:.5 D5:.5 D5:.5 D5:.25 E5:.25 F5:1.5
      E5:.25 D5:.25 C5:.5 C6:1 A5:.5 G5:.75 F5:.25 E5:.5 F5:.5 E5:1 D5:1 C5:2`),
    chords: chords(`C:4 C:1 G:1 C:2 F:2 G:2 C:2 C:8 C:4 G:4 C:4 C:1 G:1 C:2`),
  },
];
