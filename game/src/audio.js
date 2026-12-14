// WebAudio-synthesized sound for Last Tram: Midnight Line. No audio files, no network.
// Rain is filtered noise, the tram bell is two struck partials, impacts are short
// noise bursts over a sine thump. Everything is created lazily after a user gesture
// so the browser autoplay policy is never tripped.
let ctx = null;
let master = null;
let rainGain = null;
export let muted = false;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
  startRain();
  return true;
}

function startRain() {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380;
  rainGain = ctx.createGain(); rainGain.gain.value = 0.05;
  src.connect(lp); lp.connect(hp); hp.connect(rainGain); rainGain.connect(master);
  src.start();
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ensure()) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, vol, freq, q = 0.8, delay = 0, type = 'bandpass') {
  if (!ensure()) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.55;
  return muted;
}
export function sfx(name) {
  if (muted) return;
  switch (name) {
    case 'select': tone(660, 0.07, 'triangle', 0.08); break;
    case 'move': noise(0.16, 0.10, 900, 0.6); tone(210, 0.1, 'sine', 0.05, 150); break;
    case 'hit': noise(0.14, 0.28, 1800, 0.7); tone(150, 0.16, 'sine', 0.30, 60); break;
    case 'miss': noise(0.2, 0.10, 2600, 2.5); break;
    case 'push': noise(0.3, 0.22, 500, 0.6); tone(110, 0.3, 'sawtooth', 0.10, 55); break;
    case 'crash': noise(0.45, 0.4, 700, 0.5); tone(80, 0.5, 'sine', 0.45, 38); noise(0.3, 0.2, 3400, 1.2, 0.02); break;
    case 'bell': tone(1318, 0.9, 'sine', 0.16); tone(1975, 0.6, 'sine', 0.07); tone(1318, 0.9, 'sine', 0.16, null, 0.42); tone(1975, 0.6, 'sine', 0.07, null, 0.42); break;
    case 'switch': tone(320, 0.09, 'square', 0.07); tone(520, 0.12, 'square', 0.07, null, 0.1); noise(0.12, 0.12, 1200, 1); break;
    case 'heal': tone(523, 0.35, 'sine', 0.12); tone(784, 0.45, 'sine', 0.12, null, 0.14); break;
    case 'shield': tone(880, 0.3, 'triangle', 0.12, 1320); break;
    case 'tram': noise(1.5, 0.16, 240, 0.4, 0, 'lowpass'); tone(58, 1.5, 'sawtooth', 0.10, 74); break;
    case 'sparks': noise(0.5, 0.18, 4200, 0.8); break;
    case 'death': tone(300, 0.5, 'triangle', 0.16, 70); noise(0.35, 0.15, 600, 0.7); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 'triangle', 0.16, null, i * 0.16)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.15, null, i * 0.2)); break;
    case 'turn': tone(440, 0.12, 'triangle', 0.10); tone(587, 0.16, 'triangle', 0.10, null, 0.11); break;
    case 'denied': tone(180, 0.14, 'square', 0.07); break;
  }
}
