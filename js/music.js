// 用 Web Audio 即時合成的音樂盒，不需要音檔也沒有授權問題。
import { SONGS } from './songs.js';

const TRIADS = { C: [48, 52, 55], D: [50, 54, 57], F: [53, 57, 60], G: [43, 47, 50] };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class MusicBox {
  constructor(onChange = () => {}) {
    this.onChange = onChange;
    this.wanted = true;
    this.song = 0;
    this.ctx = null;
  }

  // 瀏覽器規定要有一次點擊才能出聲；還沒點之前 blocked 會是 true。
  get blocked() { return this.wanted && this.ctx?.state !== 'running'; }

  init() {
    if (this.ctx) return;
    const ctx = this.ctx = new AudioContext();
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.55;
    this.bus.connect(this.master);
    // 簡單的殘響
    const len = ctx.sampleRate * 2.2;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    const rev = ctx.createConvolver();
    rev.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    this.bus.connect(rev).connect(wet).connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    ctx.onstatechange = () => this.onChange();
    this.queue = [];
    this.at = 0;
    setInterval(() => this.schedule(), 200);
  }

  // 在使用者點擊時呼叫
  async unlock() {
    this.init();
    if (this.wanted && this.ctx.state !== 'running') await this.ctx.resume();
    this.apply();
  }

  set(on) {
    this.wanted = on;
    this.init();
    this.apply();
  }

  apply() {
    const { ctx } = this;
    const g = this.master.gain;
    clearTimeout(this.sleep);
    g.cancelScheduledValues(ctx.currentTime);
    g.setTargetAtTime(this.wanted ? 0.9 : 0, ctx.currentTime, 0.15);
    if (this.wanted) ctx.resume().catch(() => {});
    else this.sleep = setTimeout(() => { if (!this.wanted) ctx.suspend(); }, 900);
    this.onChange();
  }

  schedule() {
    const { ctx } = this;
    if (ctx.state !== 'running') return;
    if (!this.queue.length) {
      this.compose(SONGS[this.song % SONGS.length], Math.max(this.at, ctx.currentTime) + 0.3);
      this.song += 1;
    }
    while (this.queue.length && this.queue[0].t < ctx.currentTime + 1) {
      const e = this.queue.shift();
      if (e.t > ctx.currentTime - 0.05) this[e.kind](Math.max(e.t, ctx.currentTime), e.midi, e.vel, e.dur);
    }
  }

  compose(song, start) {
    const beat = 60 / song.bpm;
    // 移調後仍讓旋律落在清亮的音域
    const up = song.key > 6 ? song.key - 12 : song.key;
    const q = [];
    let end = start;
    for (let pass = 0; pass < 2; pass++) {
      let t = end;
      for (const { midi, beats } of song.melody) {
        if (midi !== null) {
          q.push({ t, kind: 'bell', midi: midi + up + (pass ? 12 : 0), vel: 0.34, dur: beats * beat });
          if (pass) q.push({ t, kind: 'bell', midi: midi + up, vel: 0.2, dur: beats * beat });
        }
        t += beats * beat;
      }
      let b = 0;
      for (const { name, beats } of song.chords) {
        const tri = TRIADS[name];
        for (let i = 0; i < beats; i++) {
          const at = end + (b + i) * beat;
          const pos = (b + i) % song.meter;
          if (pos === 0 || i === 0) q.push({ t: at, kind: 'bass', midi: tri[0] + up - 12 + (tri[0] < 46 ? 12 : 0), vel: 0.3, dur: beat * 1.8 });
          else q.push({ t: at, kind: 'bell', midi: tri[1 + ((b + i) % 2)] + up + 12, vel: 0.1, dur: beat });
          q.push({ t: at, kind: 'pluck', midi: tri[(b + i) % 3] + up + 12, vel: 0.07, dur: beat });
          if (song.bpm > 110) q.push({ t: at, kind: 'sleigh', vel: pos === 0 ? 0.05 : 0.03 });
        }
        b += beats;
      }
      end = t;
    }
    q.sort((a, b) => a.t - b.t);
    this.queue = q;
    this.at = end + 1.6;
  }

  tone(t, f, type, vel, decay, dest = this.bus) {
    const { ctx } = this;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  bell(t, midi, vel, dur = 0.5) {
    const f = hz(midi);
    const d = Math.min(2.4, 0.9 + dur);
    this.tone(t, f, 'sine', vel, d);
    this.tone(t, f * 3.01, 'sine', vel * 0.22, d * 0.4);
    this.tone(t, f * 5.4, 'sine', vel * 0.08, d * 0.18);
  }

  bass(t, midi, vel, dur) { this.tone(t, hz(midi), 'triangle', vel, dur); }

  pluck(t, midi, vel, dur) { this.tone(t, hz(midi), 'triangle', vel, dur); }

  sleigh(t, _midi, vel) {
    const { ctx } = this;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 7800;
    f.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vel, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    s.connect(f).connect(g).connect(this.bus);
    s.start(t);
  }

  /* ---------- 音效，跟著音樂開關一起靜音 ---------- */
  sparkle() {
    if (this.ctx?.state !== 'running') return;
    [76, 79, 84, 88, 91, 96].forEach((m, i) => this.bell(this.ctx.currentTime + i * 0.07, m, 0.2, 0.6));
  }

  tick() {
    if (this.ctx?.state === 'running') this.bell(this.ctx.currentTime, 84, 0.1, 0.05);
  }

  fanfare() {
    if (this.ctx?.state !== 'running') return;
    const t = this.ctx.currentTime;
    [[0, 67], [0.12, 72], [0.24, 76], [0.36, 79], [0.36, 84], [0.36, 88]]
      .forEach(([d, m]) => this.bell(t + d, m, 0.3, 1.4));
  }
}
