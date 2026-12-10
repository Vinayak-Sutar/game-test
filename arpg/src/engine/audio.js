// Synthesised sound (WebAudio, no files). Each sound is a few oscillators / filtered noise bursts with envelopes.
let ctx = null, master = null, comp = null, noiseBuf = null, on = true;
const last = {};

export function audioInit() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; }
  comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; comp.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = on ? 0.55 : 0; master.connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function setSound(v) { on = v; if (master) master.gain.value = v ? 0.55 : 0; }
export const soundOn = () => on;

const env = (g, t, a, peak, dec, sus = 0) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + dec); };
function noise(t, dur, { type = 'lowpass', f0 = 2000, f1 = 300, q = 0.8, vol = 0.5, a = 0.005, pan = 0 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); env(g, t, a, vol, dur); const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  s.connect(f); f.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(master); } else g.connect(master);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(t, dur, { type = 'sine', f0 = 440, f1 = f0, vol = 0.3, a = 0.005, detune = 0 } = {}) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); o.detune.value = detune;
  const g = ctx.createGain(); env(g, t, a, vol, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}

const S = {
  swing: t => { noise(t, 0.16, { type: 'bandpass', f0: 900, f1: 3200, q: 1.2, vol: 0.35, a: 0.02 }); },
  hit: t => { noise(t, 0.12, { f0: 3000, f1: 400, vol: 0.5 }); tone(t, 0.1, { type: 'triangle', f0: 220, f1: 90, vol: 0.35 }); },
  crit: t => { noise(t, 0.2, { f0: 5000, f1: 500, vol: 0.55 }); tone(t, 0.18, { type: 'square', f0: 180, f1: 60, vol: 0.25 }); tone(t, 0.25, { type: 'sine', f0: 1400, f1: 900, vol: 0.12 }); },
  fireCast: t => { noise(t, 0.35, { type: 'bandpass', f0: 600, f1: 2400, q: 0.7, vol: 0.4, a: 0.04 }); tone(t, 0.3, { type: 'sawtooth', f0: 90, f1: 140, vol: 0.08 }); },
  boom: t => { noise(t, 0.9, { f0: 1800, f1: 60, vol: 0.9, a: 0.003 }); tone(t, 0.7, { type: 'sine', f0: 110, f1: 35, vol: 0.7 }); noise(t + 0.05, 1.2, { type: 'bandpass', f0: 500, f1: 120, q: 0.5, vol: 0.25 }); },
  bigBoom: t => { noise(t, 1.6, { f0: 2400, f1: 40, vol: 1, a: 0.002 }); tone(t, 1.2, { type: 'sine', f0: 80, f1: 25, vol: 0.9 }); tone(t, 0.4, { type: 'square', f0: 60, f1: 30, vol: 0.2 }); noise(t + 0.1, 2.2, { type: 'bandpass', f0: 300, f1: 80, q: 0.4, vol: 0.35 }); },
  ice: t => { for (let i = 0; i < 4; i++) tone(t + i * 0.03, 0.25, { type: 'sine', f0: 2200 + Math.random() * 1800, f1: 1600, vol: 0.06 }); noise(t, 0.25, { type: 'highpass', f0: 3000, f1: 6000, vol: 0.3 }); noise(t, 0.15, { f0: 1200, f1: 200, vol: 0.4 }); },
  shatter: t => { noise(t, 0.3, { type: 'highpass', f0: 2500, f1: 7000, vol: 0.35 }); for (let i = 0; i < 5; i++) tone(t + Math.random() * 0.1, 0.12, { type: 'triangle', f0: 3000 + Math.random() * 3000, f1: 2000, vol: 0.04 }); },
  zap: t => { for (let i = 0; i < 3; i++) { tone(t + i * 0.025, 0.08, { type: 'square', f0: 1800 - i * 300, f1: 300, vol: 0.1 }); } noise(t, 0.22, { type: 'highpass', f0: 2000, f1: 5000, vol: 0.35 }); },
  thunder: t => { noise(t, 0.08, { type: 'highpass', f0: 4000, f1: 2000, vol: 0.6 }); noise(t + 0.02, 1.0, { f0: 900, f1: 60, vol: 0.6 }); },
  void: t => { tone(t, 1.4, { type: 'sawtooth', f0: 50, f1: 160, vol: 0.12, a: 0.3 }); tone(t, 1.4, { type: 'sine', f0: 70, f1: 30, vol: 0.4, a: 0.2 }); noise(t, 1.5, { type: 'bandpass', f0: 200, f1: 1500, q: 2, vol: 0.2, a: 0.4 }); },
  implode: t => { tone(t, 0.5, { type: 'sine', f0: 300, f1: 40, vol: 0.6 }); noise(t, 0.6, { f0: 4000, f1: 80, vol: 0.8 }); },
  holy: t => { [523, 659, 784, 1046].forEach((f, i) => tone(t + i * 0.02, 0.9, { type: 'sine', f0: f, vol: 0.09, a: 0.02 })); noise(t, 0.4, { type: 'highpass', f0: 3000, f1: 8000, vol: 0.2 }); },
  dash: t => { noise(t, 0.3, { type: 'bandpass', f0: 400, f1: 2500, q: 0.8, vol: 0.45, a: 0.02 }); },
  blink: t => { tone(t, 0.25, { type: 'sine', f0: 400, f1: 1800, vol: 0.2 }); noise(t, 0.2, { type: 'highpass', f0: 1500, f1: 6000, vol: 0.2 }); },
  pickup: t => { tone(t, 0.12, { type: 'triangle', f0: 880, f1: 1320, vol: 0.15 }); tone(t + 0.06, 0.15, { type: 'triangle', f0: 1320, f1: 1760, vol: 0.12 }); },
  coin: t => { tone(t, 0.08, { type: 'square', f0: 1900, vol: 0.05 }); tone(t + 0.05, 0.2, { type: 'square', f0: 2500, vol: 0.05 }); },
  loot: t => { [660, 880, 1320].forEach((f, i) => tone(t + i * 0.07, 0.5, { type: 'triangle', f0: f, vol: 0.12 })); },
  legend: t => { [392, 523, 659, 784, 1046].forEach((f, i) => tone(t + i * 0.09, 1.2, { type: 'triangle', f0: f, vol: 0.13 })); noise(t, 1.5, { type: 'bandpass', f0: 2000, f1: 6000, q: 3, vol: 0.12, a: 0.3 }); },
  level: t => { [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(t + i * 0.08, 1.4, { type: 'triangle', f0: f, vol: 0.12 })); },
  hurt: t => { noise(t, 0.2, { f0: 1500, f1: 200, vol: 0.5 }); tone(t, 0.2, { type: 'sawtooth', f0: 160, f1: 80, vol: 0.15 }); },
  enemyDie: t => { noise(t, 0.4, { f0: 1200, f1: 100, vol: 0.4 }); tone(t, 0.35, { type: 'sawtooth', f0: 220, f1: 50, vol: 0.12 }); },
  slam: t => { noise(t, 0.5, { f0: 800, f1: 50, vol: 0.8 }); tone(t, 0.45, { type: 'sine', f0: 70, f1: 30, vol: 0.7 }); },
  spit: t => { tone(t, 0.2, { type: 'sine', f0: 300, f1: 900, vol: 0.12 }); noise(t, 0.15, { type: 'bandpass', f0: 1000, f1: 2000, vol: 0.2 }); },
  potion: t => { for (let i = 0; i < 4; i++) tone(t + i * 0.05, 0.12, { type: 'sine', f0: 500 + i * 150, f1: 600 + i * 150, vol: 0.12 }); },
  // the unblockable red flare: a sharp, bright ping; the interruptible gold windup: a low rising hum
  redflare: t => { tone(t, 0.35, { type: 'triangle', f0: 2100, f1: 1500, vol: 0.16 }); tone(t + 0.02, 0.3, { type: 'sine', f0: 3150, f1: 2400, vol: 0.08 }); },
  goldwind: t => { tone(t, 0.45, { type: 'sine', f0: 220, f1: 440, vol: 0.12, a: 0.08 }); tone(t, 0.45, { type: 'triangle', f0: 660, f1: 880, vol: 0.04, a: 0.1 }); },
  ward: t => { tone(t, 0.2, { type: 'sine', f0: 520, f1: 780, vol: 0.12, a: 0.01 }); },
  parry: t => { tone(t, 0.5, { type: 'triangle', f0: 1760, f1: 1320, vol: 0.2 }); tone(t, 0.4, { type: 'sine', f0: 880, f1: 660, vol: 0.18 }); noise(t, 0.12, { type: 'highpass', f0: 3000, f1: 6000, vol: 0.3 }); },
  riposte: t => { noise(t, 0.3, { f0: 5000, f1: 300, vol: 0.7 }); tone(t, 0.5, { type: 'sine', f0: 120, f1: 40, vol: 0.7 }); tone(t + 0.05, 0.6, { type: 'triangle', f0: 990, f1: 700, vol: 0.12 }); },
  flask: t => { for (let i = 0; i < 3; i++) tone(t + i * 0.07, 0.18, { type: 'sine', f0: 400 + i * 120, f1: 480 + i * 140, vol: 0.1 }); },
  jump: t => { noise(t, 0.18, { type: 'bandpass', f0: 500, f1: 1400, q: 1, vol: 0.25, a: 0.01 }); },
  land: t => { noise(t, 0.16, { f0: 900, f1: 120, vol: 0.35 }); tone(t, 0.12, { type: 'sine', f0: 90, f1: 45, vol: 0.3 }); },
  whirl: t => { noise(t, 0.3, { type: 'bandpass', f0: 500, f1: 1800, q: 1.5, vol: 0.3, a: 0.05 }); },
  nomana: t => { tone(t, 0.12, { type: 'square', f0: 220, f1: 180, vol: 0.06 }); },
  roar: t => { tone(t, 1.2, { type: 'sawtooth', f0: 90, f1: 55, vol: 0.25, a: 0.08 }); noise(t, 1.2, { type: 'bandpass', f0: 400, f1: 200, q: 1, vol: 0.4, a: 0.1 }); },
};
export function sfx(name, gap = 35) {
  if (!ctx || !on || !S[name]) return; const now = performance.now(); if (last[name] && now - last[name] < gap) return; last[name] = now;
  try { S[name](ctx.currentTime + 0.005); } catch (_) {}
}
