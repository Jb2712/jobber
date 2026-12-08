/** Synthesised sound effects (no audio files). Muted by default; preference in localStorage. */
const KEY = 'jobber-sound';
let ctx: AudioContext | null = null;

export function soundOn(): boolean {
  return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === 'on';
}
export function setSound(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
  window.dispatchEvent(new Event('jobber-sound'));
}

function ac(): AudioContext | null {
  if (!soundOn()) return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'square', vol = 0.08) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start);
  o.stop(a.currentTime + start + dur + 0.02);
}

function noise(start: number, dur: number, vol = 0.06) {
  const a = ac();
  if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource();
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 900;
  const g = a.createGain();
  g.gain.value = vol;
  s.buffer = buf;
  s.connect(f).connect(g).connect(a.destination);
  s.start(a.currentTime + start);
}

export const sfx = {
  bell: () => [0, 0.18, 0.36].forEach((t) => tone(1320, t, 0.5, 'triangle', 0.12)),
  correct: (big: boolean) => {
    [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.25));
    noise(0.05, big ? 1.4 : 0.7, big ? 0.12 : 0.06);
  },
  wrong: () => tone(140, 0, 0.18, 'sawtooth', 0.06),
  tick: () => tone(880, 0, 0.05, 'square', 0.04),
  timeout: () => [0, 0.25, 0.5].forEach((t) => tone(220, t, 0.18, 'square', 0.07)),
  promote: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.3, 'square', 0.07)),
};
