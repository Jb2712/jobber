/**
 * Arena soundscape, synthesised with Web Audio (no audio files).
 *
 * Everything plays through a shared bus: a convolution "arena" reverb and a compressor,
 * so sounds sit in a room instead of beeping at you. Most of the palette lives in the low
 * and middle register: the ring bell, bodies hitting the canvas, the referee slapping the
 * mat, pyro, a distorted entrance-theme riff and a crowd that pops, groans and claps.
 *
 * `createArenaAudio` works on any (Offline)AudioContext so it can be rendered and measured in tests.
 * On by default; the preference is stored in localStorage.
 */
const KEY = 'jobber-sound';

export function soundOn(): boolean {
  try {
    return typeof localStorage === 'undefined' || localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSound(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
  memo = on;
  if (!on) live?.bed(0);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('jobber-sound'));
}
let memo: boolean | null = null;
const enabled = () => memo ?? soundOn();

export type ArenaAudio = ReturnType<typeof createArenaAudio>;

export function createArenaAudio(a: BaseAudioContext, dest: AudioNode = a.destination) {
  // ---- bus: dry + arena reverb -> compressor -> master
  const master = a.createGain();
  master.gain.value = 0.8;
  const comp = a.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.25;
  comp.connect(master).connect(dest);
  const dry = a.createGain();
  dry.connect(comp);
  const verb = a.createConvolver();
  verb.buffer = impulse(a, 2.6);
  const wet = a.createGain();
  wet.gain.value = 0.32;
  verb.connect(wet).connect(comp);
  const send = (node: AudioNode, amount = 1) => {
    node.connect(dry);
    if (amount > 0) {
      const g = a.createGain();
      g.gain.value = amount;
      node.connect(g).connect(verb);
    }
  };

  const white = noiseBuffer(a, 2, 'white');
  const brown = noiseBuffer(a, 4, 'brown');
  const now = () => a.currentTime + 0.01;

  function env(p: AudioParam, t: number, attack: number, peak: number, decay: number) {
    p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(peak, t + attack);
    p.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function noise(buf: AudioBuffer, t: number, dur: number, offset = Math.random()) {
    const s = a.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start(t, offset * (buf.duration - 0.1));
    s.stop(t + dur + 0.05);
    return s;
  }
  function filter(type: BiquadFilterType, freq: number, q = 0.7) {
    const f = a.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }
  function osc(type: OscillatorType, freq: number, t: number, dur: number) {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  /** The ring bell: inharmonic partials with a metallic strike, decaying into the arena. */
  function bell(t = now(), strikes = 3, gap = 0.24) {
    const partials: [number, number, number][] = [
      [1, 0.5, 1.6],
      [2.02, 0.22, 1.0],
      [2.76, 0.28, 0.8],
      [4.07, 0.12, 0.45],
      [5.43, 0.07, 0.3],
    ];
    for (let i = 0; i < strikes; i++) {
      const st = t + i * gap;
      for (const [ratio, vol, decay] of partials) {
        const o = osc('sine', 590 * ratio, st, decay);
        const g = a.createGain();
        env(g.gain, st, 0.003, vol * 0.35, decay);
        o.connect(g);
        send(g, 0.8);
      }
      const clang = noise(white, st, 0.05);
      const g = a.createGain();
      env(g.gain, st, 0.001, 0.05, 0.04);
      clang.connect(filter('bandpass', 3200, 2)).connect(g);
      send(g, 0.5);
    }
  }

  /** A body hitting the canvas: low thud, canvas slap and a rattle of ring springs. */
  function slam(t = now(), power = 1) {
    const o = osc('sine', 120, t, 0.5);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    const g = a.createGain();
    env(g.gain, t, 0.004, 0.9 * power, 0.42);
    o.connect(g);
    send(g, 0.35);
    const slap = noise(white, t, 0.2);
    const sg = a.createGain();
    env(sg.gain, t, 0.002, 0.35 * power, 0.13);
    slap.connect(filter('lowpass', 900)).connect(sg);
    send(sg, 0.5);
    const rattle = noise(white, t + 0.02, 0.35);
    const rg = a.createGain();
    env(rg.gain, t + 0.02, 0.01, 0.05 * power, 0.3);
    rattle.connect(filter('bandpass', 1900, 6)).connect(rg);
    send(rg, 0.6);
  }

  /** The referee's hand slapping the mat. Builds with the count. */
  function matSlap(t = now(), power = 0.7) {
    const o = osc('sine', 170, t, 0.15);
    o.frequency.exponentialRampToValueAtTime(75, t + 0.1);
    const g = a.createGain();
    env(g.gain, t, 0.002, 0.55 * power, 0.13);
    o.connect(g);
    send(g, 0.4);
    const n = noise(white, t, 0.1);
    const ng = a.createGain();
    env(ng.gain, t, 0.001, 0.45 * power, 0.07);
    n.connect(filter('bandpass', 1100, 0.9)).connect(ng);
    send(ng, 0.6);
  }

  /** Crowd pop/roar: brown-noise body, a vowel-shaped "whoa" layer and restless chatter. */
  function crowd(t = now(), intensity = 0.6, dur = 1.8) {
    const body = noise(brown, t, dur + 0.6);
    const voices = noise(white, t, dur + 0.6);
    const bg = a.createGain();
    const vg = a.createGain();
    const peak = 0.25 + 0.55 * intensity;
    for (const [g, k] of [[bg, 1], [vg, 0.18]] as const) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak * k, t + 0.09);
      g.gain.setTargetAtTime(peak * k * 0.75, t + 0.2, 0.4);
      g.gain.setTargetAtTime(0.0001, t + dur * 0.7, dur * 0.25);
    }
    body.connect(filter('bandpass', 420, 0.6)).connect(bg);
    // "Whoa": two formants that open up as the pop lands.
    const f1 = filter('bandpass', 520, 4);
    const f2 = filter('bandpass', 900, 5);
    f1.frequency.linearRampToValueAtTime(720, t + 0.3);
    f2.frequency.linearRampToValueAtTime(1150, t + 0.3);
    voices.connect(f1).connect(vg);
    voices.connect(f2).connect(vg);
    // Chatter: slow random wobble on the voices.
    const lfo = osc('sine', 5 + Math.random() * 3, t, dur + 0.6);
    const depth = a.createGain();
    depth.gain.value = peak * 0.05;
    lfo.connect(depth).connect(vg.gain);
    send(bg, 0.7);
    send(vg, 0.7);
  }

  /** The disappointed "awww": formants sliding from ah to oh as the pitch falls. */
  function aww(t = now(), vol = 0.6) {
    const n = noise(white, t, 1.6);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol * 0.5, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    const f1 = filter('bandpass', 820, 6);
    const f2 = filter('bandpass', 1250, 7);
    f1.frequency.exponentialRampToValueAtTime(430, t + 1.3);
    f2.frequency.exponentialRampToValueAtTime(760, t + 1.3);
    n.connect(f1).connect(g);
    n.connect(f2).connect(g);
    const b = noise(brown, t, 1.6);
    const bg = a.createGain();
    env(bg.gain, t, 0.3, vol * 0.25, 1.1);
    b.connect(filter('lowpass', 500)).connect(bg);
    send(g, 0.8);
    send(bg, 0.6);
  }

  /** Scattered applause: lots of tiny claps across the room. */
  function applause(t = now(), dur = 2, density = 1) {
    const claps = Math.round(dur * 38 * density);
    for (let i = 0; i < claps; i++) {
      const ct = t + Math.random() * dur * (0.4 + 0.6 * Math.random());
      clap(ct, 0.06 + Math.random() * 0.08, 750 + Math.random() * 1050);
    }
  }
  function clap(t: number, vol: number, freq: number) {
    const n = noise(white, t, 0.04);
    const g = a.createGain();
    env(g.gain, t, 0.001, vol, 0.03);
    n.connect(filter('bandpass', freq, 1.4)).connect(g);
    send(g, 0.7);
  }
  /** The crowd's "this is awesome" five-clap: clap, clap, clap-clap-clap, twice. */
  function chant(t = now()) {
    const beat = [0, 0.32, 0.64, 0.8, 0.96];
    for (const bar of [0, 1.45]) for (const b of beat) for (let k = 0; k < 14; k++) clap(t + bar + b + Math.random() * 0.025, 0.05, 800 + Math.random() * 1400);
    crowd(t + 2.6, 0.75, 1.6);
  }

  /** Pyro: a rising whoosh, then booms. */
  function pyro(t = now(), booms = 1) {
    const n = noise(white, t, 0.6);
    const f = filter('bandpass', 300, 1.2);
    f.frequency.exponentialRampToValueAtTime(2600, t + 0.45);
    const g = a.createGain();
    env(g.gain, t, 0.35, 0.18, 0.15);
    n.connect(f).connect(g);
    send(g, 0.4);
    for (let i = 0; i < booms; i++) {
      const bt = t + 0.48 + i * 0.32;
      const o = osc('sine', 80, bt, 1);
      o.frequency.exponentialRampToValueAtTime(30, bt + 0.6);
      const og = a.createGain();
      env(og.gain, bt, 0.005, 0.8, 0.8);
      o.connect(og);
      send(og, 0.5);
      const bn = noise(brown, bt, 0.8);
      const bg = a.createGain();
      env(bg.gain, bt, 0.005, 0.6, 0.6);
      bn.connect(filter('lowpass', 380)).connect(bg);
      send(bg, 0.6);
    }
  }

  /** A short entrance-theme stinger: palm-muted power chords through overdrive, with a kick drum. */
  function riff(t = now()) {
    const drive = a.createWaveShaper();
    drive.curve = overdrive(18);
    const tone = filter('lowpass', 2300, 0.8);
    const amp = a.createGain();
    amp.gain.value = 0.22;
    drive.connect(tone).connect(amp);
    send(amp, 0.35);
    const e = 82.41, g2 = 98, a2 = 110, d2 = 73.42;
    const step = 0.17;
    const notes: [number, number, number][] = [
      [e, 0, 0.12], [e, 1, 0.12], [e, 2, 0.12], [g2, 3, 0.28], [e, 5, 0.12], [e, 6, 0.12], [a2, 7, 0.28], [d2, 9, 0.2], [e, 10, 1.1],
    ];
    for (const [root, at, len] of notes) {
      const nt = t + at * step;
      for (const [mult, det] of [[1, -4], [1.5, 3], [2, 5]] as const) {
        const o = osc('sawtooth', root * mult, nt, len + 0.1);
        o.detune.value = det;
        const g = a.createGain();
        env(g.gain, nt, 0.005, 0.5, len);
        o.connect(g).connect(drive);
      }
    }
    for (const at of [0, 3, 5, 7, 9, 10]) kick(t + at * step);
    crowd(t + 0.1, 0.9, 2.4);
  }
  function kick(t: number) {
    const o = osc('sine', 130, t, 0.3);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    const g = a.createGain();
    env(g.gain, t, 0.002, 0.7, 0.25);
    o.connect(g);
    send(g, 0.15);
  }

  /** Championship-belt shine: a soft mallet arpeggio in the middle register, then an "ooh". */
  function trophy(t = now()) {
    [392, 493.88, 587.33, 783.99].forEach((f, i) => {
      const nt = t + i * 0.1;
      for (const [mult, vol] of [[1, 0.22], [3.99, 0.04]] as const) {
        const o = osc('sine', f * mult, nt, 1.3);
        const g = a.createGain();
        env(g.gain, nt, 0.004, vol, mult === 1 ? 1.2 : 0.4);
        o.connect(g);
        send(g, 0.9);
      }
    });
    crowd(t + 0.25, 0.35, 1.2);
  }

  /** A wrong guess: a dull boot on the ring apron. Quiet: you can keep guessing. */
  function thud(t = now()) {
    const o = osc('sine', 190, t, 0.15);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.08);
    const g = a.createGain();
    env(g.gain, t, 0.002, 0.3, 0.11);
    o.connect(g);
    send(g, 0.25);
    const n = noise(white, t, 0.06);
    const ng = a.createGain();
    env(ng.gain, t, 0.001, 0.12, 0.05);
    n.connect(filter('lowpass', 600)).connect(ng);
    send(ng, 0.3);
  }

  /** A falling whoosh, for skipping. */
  function whoosh(t = now()) {
    const n = noise(white, t, 0.45);
    const f = filter('bandpass', 1600, 1.5);
    f.frequency.exponentialRampToValueAtTime(260, t + 0.38);
    const g = a.createGain();
    env(g.gain, t, 0.08, 0.16, 0.3);
    n.connect(f).connect(g);
    send(g, 0.5);
  }

  // ---- the crowd bed: a low murmur under each question, louder in bigger arenas
  let bedNodes: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  function bed(level: number) {
    const t = a.currentTime;
    if (level <= 0) {
      if (bedNodes) {
        const b = bedNodes;
        b.gain.gain.cancelScheduledValues(t);
        b.gain.gain.setTargetAtTime(0.0001, t, 0.35);
        b.src.stop(t + 2);
        bedNodes = null;
      }
      return;
    }
    if (!bedNodes) {
      const src = a.createBufferSource();
      src.buffer = brown;
      src.loop = true;
      const gain = a.createGain();
      gain.gain.value = 0.0001;
      const lfo = a.createOscillator();
      lfo.frequency.value = 0.23;
      const depth = a.createGain();
      depth.gain.value = 0.012;
      lfo.connect(depth).connect(gain.gain);
      lfo.start();
      src.connect(filter('bandpass', 380, 0.5)).connect(gain);
      send(gain, 0.8);
      src.start(t, Math.random() * 3);
      src.onended = () => lfo.stop();
      bedNodes = { src, gain };
    }
    bedNodes.gain.gain.cancelScheduledValues(t);
    bedNodes.gain.gain.setTargetAtTime(0.02 + 0.07 * Math.min(1, level), t, 0.6);
  }

  return { bell, slam, matSlap, crowd, aww, applause, chant, pyro, riff, trophy, thud, whoosh, bed, master };
}

function impulse(a: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(a.sampleRate * seconds);
  const buf = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // Early reflections, then a smooth, darkening tail.
      const t = i / len;
      last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
      d[i] = last * Math.pow(1 - t, 3.2) * (i < a.sampleRate * 0.012 ? 0.3 : 1);
    }
  }
  return buf;
}

function noiseBuffer(a: BaseAudioContext, seconds: number, kind: 'white' | 'brown'): AudioBuffer {
  const len = Math.floor(a.sampleRate * seconds);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  return buf;
}

function overdrive(k: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return curve;
}

// ---- live engine used by the game
let ctx: AudioContext | null = null;
let live: ArenaAudio | null = null;

function engine(): ArenaAudio | null {
  if (!enabled() || typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    live = createArenaAudio(ctx);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return live;
}

/** Game events mapped to arena sounds. Safe to call anywhere: silent when muted or unsupported. */
export const sfx = {
  /** Opening bell. */
  bell: () => {
    const e = engine();
    if (!e) return;
    e.bell();
    e.crowd(undefined, 0.45, 1.6);
  },
  /** A correct answer: the rarer it is (points), the bigger the reaction. */
  correct: (points: number | boolean) => {
    const e = engine();
    if (!e) return;
    const p = typeof points === 'boolean' ? (points ? 65 : 25) : points;
    e.bed(0);
    e.slam(undefined, 0.55 + p / 220);
    if (p >= 100) {
      e.pyro(undefined, 2);
      e.crowd(undefined, 1, 2.4);
      e.chant(ctxTime() + 1.6);
    } else if (p >= 85) {
      e.pyro(undefined, 1);
      e.crowd(undefined, 0.9, 2.4);
    } else if (p >= 45) {
      e.crowd(undefined, 0.35 + p / 150, 1.4 + p / 60);
      e.applause(ctxTime() + 0.2, 1.6, 0.8);
    } else {
      e.crowd(undefined, 0.15 + p / 200, 1.1);
      e.applause(ctxTime() + 0.15, 1.1, 0.45);
    }
  },
  /** A guess that isn't on the list (you can keep trying). */
  wrong: () => engine()?.thud(),
  /** One referee count in the final seconds. `secondsLeft` makes each slap land harder. */
  tick: (secondsLeft = 3) => engine()?.matSlap(undefined, 0.45 + (6 - Math.min(5, secondsLeft)) * 0.1),
  /** Time ran out: the bell rings the match off and the crowd groans. */
  timeout: () => {
    const e = engine();
    if (!e) return;
    e.bed(0);
    e.bell(undefined, 3, 0.2);
    e.aww(ctxTime() + 0.25);
  },
  skip: () => {
    const e = engine();
    if (!e) return;
    e.bed(0);
    e.whoosh();
    e.aww(ctxTime() + 0.1, 0.35);
  },
  /** Moved up to a bigger arena: entrance-theme stinger and a roar. */
  promote: () => engine()?.riff(ctxTime() + 0.6),
  trophy: () => engine()?.trophy(),
  /** The end of the show. */
  results: (score: number) => {
    const e = engine();
    if (!e) return;
    e.bed(0);
    if (score >= 450) {
      e.riff();
      e.applause(ctxTime() + 1.6, 2.4, 1.2);
    } else {
      e.bell(undefined, 1);
      e.applause(ctxTime() + 0.2, 2.2, 0.5 + score / 900);
    }
  },
  /** Crowd murmur under a question (0 fades it out). */
  bed: (level: number) => engine()?.bed(level),
};

function ctxTime() {
  return (ctx?.currentTime ?? 0) + 0.01;
}
