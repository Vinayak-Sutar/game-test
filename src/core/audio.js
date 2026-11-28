// Tiny WebAudio synth for placeholder SFX. Unlocks on the first user gesture (iOS needs touchend/click).
const AU = { ctx: null, master: null, nb: null, on: true };
export function audioInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const A = new C(); AU.ctx = A; AU.master = A.createGain(); AU.master.gain.value = 0.5; AU.master.connect(A.destination);
    const b = A.createBuffer(1, A.sampleRate, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; AU.nb = b;
  } catch (_) { AU.ctx = null; }
}
for (const ev of ['touchend', 'click', 'keydown']) addEventListener(ev, audioInit, { passive: true });
function tone(f, dur, o = {}) {
  const A = AU.ctx; if (!A || !AU.on) return; const t = A.currentTime + (o.delay || 0), os = A.createOscillator(), g = A.createGain();
  os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t); if (o.slide) os.frequency.exponentialRampToValueAtTime(Math.max(20, f * o.slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol ?? 0.2, t + (o.att || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  os.connect(g); g.connect(AU.master); os.start(t); os.stop(t + dur + 0.05);
}
function noise(dur, o = {}) {
  const A = AU.ctx; if (!A || !AU.on || !AU.nb) return; const t = A.currentTime + (o.delay || 0), s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain();
  s.buffer = AU.nb; f.type = o.ft || 'lowpass'; f.frequency.setValueAtTime(o.f || 1200, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur); f.Q.value = o.q || 1;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol ?? 0.2, t + (o.att || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(AU.master); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.05);
}
const SFX = {
  draw: () => noise(0.5, { f: 300, f2: 1400, ft: 'bandpass', q: 3, vol: 0.05, att: 0.2 }),
  perfect: () => { tone(1320, 0.3, { vol: 0.08 }); tone(1980, 0.35, { vol: 0.05, delay: 0.03 }); },
  twang: (p, perf) => { tone(170 + p * 130, 0.2, { type: 'triangle', slide: 0.45, vol: 0.24 }); noise(0.07, { f: 3200, ft: 'highpass', vol: 0.12 }); if (perf) { tone(1320, 0.4, { vol: 0.1 }); tone(1980, 0.4, { vol: 0.05, delay: 0.03 }); } },   // the 2D build's twang
  creak: p => { noise(0.05, { f: 380 + p * 900, ft: 'bandpass', q: 9, vol: 0.03 + p * 0.03 }); tone(90 + p * 70, 0.05, { type: 'square', vol: 0.008 }); },
  pierce: crit => { noise(0.04, { f: 4200, ft: 'highpass', vol: crit ? 0.16 : 0.1 }); tone(crit ? 520 : 360, 0.09, { type: 'triangle', slide: 0.45, vol: 0.08 }); },
  thwack: p => { tone(80 + (p || 0.5) * 30, 0.1, { type: 'triangle', slide: 0.5, vol: 0.22 }); noise(0.05, { f: 1100, vol: 0.14 }); tone(210, 0.22, { type: 'triangle', slide: 0.9, vol: 0.035, delay: 0.02 }); },
  slam: h => { tone(52, 0.5, { type: 'triangle', slide: 0.5, vol: 0.34 }); tone(95, 0.18, { type: 'square', slide: 0.4, vol: 0.06 }); noise(0.4, { f: 900, f2: 120, vol: 0.26 }); noise(0.12, { f: 2600, ft: 'highpass', vol: 0.12, delay: 0.02 }); tone(30 + (h || 1) * 4, 0.35, { slide: 0.7, vol: 0.2, delay: 0.01 }); },
  splash: () => { noise(0.3, { f: 2200, f2: 380, vol: 0.14 }); tone(420, 0.08, { slide: 1.8, vol: 0.04 }); },
  hit: crit => { tone(crit ? 110 : 150, 0.14, { slide: 0.5, vol: 0.3 }); noise(0.08, { f: crit ? 1800 : 900, vol: 0.18 }); },
  thunk: () => { tone(95, 0.1, { type: 'square', slide: 0.6, vol: 0.06 }); noise(0.05, { f: 600, vol: 0.1 }); },
  dash: () => noise(0.2, { f: 600, f2: 3000, ft: 'bandpass', q: 1.5, vol: 0.12 }),
  ui: () => { tone(700, 0.08, { vol: 0.06 }); tone(1050, 0.1, { vol: 0.04, delay: 0.04 }); },
  whoosh: () => noise(0.4, { f: 400, f2: 1600, ft: 'bandpass', q: 1.2, vol: 0.1 }),
};
const last = {};
export function sfx(n, a, b) { if (!AU.ctx) return; const now = performance.now(); if (last[n] && now - last[n] < 40) return; last[n] = now; try { SFX[n](a, b); } catch (_) {} }
export function setSound(on) { AU.on = on; if (AU.master) AU.master.gain.value = on ? 0.5 : 0; }
