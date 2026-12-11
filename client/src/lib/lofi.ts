/**
 * Amagi FM: lofi beats to focus to, generated live in the browser with Web
 * Audio. No samples and no files: every chord, drum hit and crackle is
 * synthesized as it plays.
 *
 * It behaves like a 24/7 stream, not a playlist: what plays is decided by the
 * wall clock (bar n of the station), so pressing play joins the broadcast
 * mid-song and nobody can skip or choose. Every TRACK_BARS bars the station
 * moves to a new "track": a new key, chord progression, drum feel and title,
 * all seeded from the track number.
 *
 * Sound: jazzy 7th/9th chords on a soft electric piano, a round bass, a
 * swung boom-bap kit (kick, muted snare, hats), a sparse melody on some
 * tracks, vinyl crackle, a slight tape wobble and a warm low-pass over it all.
 */
import { useSyncExternalStore } from 'react';

const BPM = 74;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
/** Bars per track: about two and a half minutes. */
const TRACK_BARS = 48;
/** How late the swung offbeat 8th lands (0.5 = straight). */
const SWING = 0.6;
const LOOKAHEAD = 0.35;

// ── Seeded randomness, so the station is the same for everyone ───────────────
function hash(n: number) {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}
function rng(seed: number) {
  let s = hash(seed) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// ── Music ────────────────────────────────────────────────────────────────────
/** Four-bar progressions, as voicings in semitones above the key's root. */
const PROGRESSIONS: number[][][] = [
  [[5, 9, 12, 16], [4, 7, 11, 14], [2, 5, 9, 12], [0, 4, 7, 11]], // IVmaj7 iii7 ii7 Imaj7
  [[2, 5, 9, 12, 16], [7, 11, 14, 17], [0, 4, 7, 11, 14], [9, 12, 16, 19]], // ii9 V7 Imaj9 vi7
  [[0, 4, 7, 11], [9, 13, 16, 19], [2, 5, 9, 12], [7, 11, 14, 17]], // Imaj7 VI7 ii7 V7
  [[9, 12, 16, 19, 23], [5, 9, 12, 16], [0, 4, 7, 11], [7, 11, 14, 16]], // vi9 IVmaj7 Imaj7 V6
  [[3, 7, 10, 14], [2, 5, 9, 12], [0, 3, 7, 10], [-2, 2, 5, 9]], // bIIImaj7 ii7 i7 bVIImaj7
  [[0, 4, 7, 11, 14], [5, 9, 12, 16, 19], [4, 7, 11, 14], [9, 12, 16, 19]], // Imaj9 IVmaj9 iii7 vi7
];
const KEYS = [0, 2, 3, 5, 7, 8, 10]; // C D Eb F G Ab Bb
const KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

const TITLES_A = ['rain on the', 'lanterns at', 'tea and', 'moss on the', 'clouds over', 'paper cranes and', 'leaves for', 'the long', 'quiet', 'window seat,', 'notes from', 'a walk to the'];
const TITLES_B = ['cabin roof', 'dusk', 'old journals', 'sky gate', 'the last island', 'Sora', 'tomorrow', 'quiet', 'mornings', 'the pond', 'grandma', 'well'];

export interface Track {
  n: number;
  title: string;
  key: string;
  progression: number[][];
  root: number;
  melody: boolean;
  busyHats: boolean;
}

export function trackAt(n: number): Track {
  const r = rng(n * 7919 + 17);
  const root = KEYS[Math.floor(r() * KEYS.length)];
  const progression = PROGRESSIONS[Math.floor(r() * PROGRESSIONS.length)];
  const a = TITLES_A[Math.floor(r() * TITLES_A.length)];
  const b = TITLES_B[Math.floor(r() * TITLES_B.length)];
  return { n, title: `${a} ${b}`, key: KEY_NAMES[root], progression, root, melody: r() < 0.65, busyHats: r() < 0.5 };
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ── Engine ───────────────────────────────────────────────────────────────────
interface Engine {
  ctx: AudioContext;
  out: GainNode; // master
  music: GainNode; // instruments → wobble → warmth → master
  drums: GainNode;
  analyser: AnalyserNode;
  noise: AudioBuffer;
  crackle: AudioBufferSourceNode;
  lfo: OscillatorNode;
  /** Wall-clock seconds at ctx time 0, to map station bars onto the audio clock. */
  wall0: number;
  nextBar: number;
  timer: number;
}

let engine: Engine | null = null;
let playing = false;
let current: Track = trackAt(Math.floor(stationBar() / TRACK_BARS));
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

function stationBar(atWallSeconds = Date.now() / 1000) {
  return Math.floor(atWallSeconds / BAR);
}

function makeNoise(ctx: AudioContext, seconds: number) {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** Vinyl: a quiet hiss with sparse pops and clicks, looped. */
function makeCrackle(ctx: AudioContext) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) {
    let v = (Math.random() * 2 - 1) * 0.012;
    if (Math.random() < 0.0006) v += (Math.random() * 2 - 1) * 0.7; // pop
    d[i] = v;
  }
  return b;
}

function build(): Engine {
  const ctx = new AudioContext();
  const out = ctx.createGain();
  out.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20;
  comp.ratio.value = 3;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 64;
  out.connect(comp).connect(analyser).connect(ctx.destination);

  // warmth: a soft low-pass over everything
  const warm = ctx.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 2600;
  warm.Q.value = 0.4;
  warm.connect(out);

  // tape wobble: a slowly modulated short delay bends the pitch a hair
  const wobble = ctx.createDelay(0.05);
  wobble.delayTime.value = 0.012;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.45;
  const depth = ctx.createGain();
  depth.gain.value = 0.0012;
  lfo.connect(depth).connect(wobble.delayTime);
  lfo.start();
  const music = ctx.createGain();
  music.gain.value = 0.9;
  music.connect(wobble).connect(warm);

  const drums = ctx.createGain();
  drums.gain.value = 0.75;
  drums.connect(warm);

  const crackleGain = ctx.createGain();
  crackleGain.gain.value = 0.35;
  const crackle = ctx.createBufferSource();
  crackle.buffer = makeCrackle(ctx);
  crackle.loop = true;
  const hissFilter = ctx.createBiquadFilter();
  hissFilter.type = 'highpass';
  hissFilter.frequency.value = 900;
  crackle.connect(hissFilter).connect(crackleGain).connect(out);
  crackle.start();

  return {
    ctx,
    out,
    music,
    drums,
    analyser,
    noise: makeNoise(ctx, 1),
    crackle,
    lfo,
    wall0: Date.now() / 1000 - ctx.currentTime,
    nextBar: stationBar() + 1,
    timer: 0,
  };
}

// ── Instruments ──────────────────────────────────────────────────────────────
function keys(e: Engine, t: number, midi: number, len: number, vel: number) {
  const { ctx } = e;
  const f = midiHz(midi);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.055 * vel, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.value = f;
  const tine = ctx.createOscillator(); // the bell of an electric piano
  tine.type = 'triangle';
  tine.frequency.value = f * 2.001;
  const tg = ctx.createGain();
  tg.gain.setValueAtTime(0.35, t);
  tg.gain.exponentialRampToValueAtTime(0.01, t + 0.4);
  body.connect(g);
  tine.connect(tg).connect(g);
  g.connect(e.music);
  body.start(t);
  tine.start(t);
  body.stop(t + len + 0.05);
  tine.stop(t + len + 0.05);
}

function bass(e: Engine, t: number, midi: number, len: number) {
  const { ctx } = e;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = midiHz(midi);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
  g.gain.setValueAtTime(0.22, t + len * 0.6);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(lp).connect(g).connect(e.music);
  o.start(t);
  o.stop(t + len + 0.05);
}

function lead(e: Engine, t: number, midi: number, len: number) {
  const { ctx } = e;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = midiHz(midi);
  const vib = ctx.createOscillator();
  vib.frequency.value = 5;
  const vd = ctx.createGain();
  vd.gain.value = midiHz(midi) * 0.006;
  vib.connect(vd).connect(o.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.045, t + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(e.music);
  o.start(t);
  vib.start(t);
  o.stop(t + len + 0.05);
  vib.stop(t + len + 0.05);
}

function kick(e: Engine, t: number, vel = 1) {
  const { ctx } = e;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(130, t);
  o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.85 * vel, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
  o.connect(g).connect(e.drums);
  o.start(t);
  o.stop(t + 0.4);
}

function noiseHit(e: Engine, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, len: number) {
  const { ctx } = e;
  const src = ctx.createBufferSource();
  src.buffer = e.noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(g).connect(e.drums);
  src.start(t, Math.random() * 0.5);
  src.stop(t + len + 0.02);
}

function snare(e: Engine, t: number) {
  noiseHit(e, t, 'bandpass', 1800, 0.7, 0.32, 0.2); // muted, like a towel on the snare
  const { ctx } = e;
  const o = ctx.createOscillator();
  o.frequency.value = 190;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(g).connect(e.drums);
  o.start(t);
  o.stop(t + 0.12);
}

const hat = (e: Engine, t: number, vel: number) => noiseHit(e, t, 'highpass', 7500, 0.5, 0.09 * vel, 0.045);

// ── The score: one bar at a time ─────────────────────────────────────────────
/** Time of 8th-note step `s` (0–7) in a bar starting at `t`, swung. */
const step = (t: number, s: number) => t + Math.floor(s / 2) * BEAT + (s % 2 ? BEAT * SWING : 0);

function playBar(e: Engine, bar: number, t: number) {
  const trackN = Math.floor(bar / TRACK_BARS);
  const tr = trackAt(trackN);
  if (tr.n !== current.n) {
    current = tr;
    emit();
  }
  const inTrack = bar - trackN * TRACK_BARS;
  const r = rng(bar * 131 + 7);
  const chord = tr.progression[inTrack % 4];
  const base = 57 + tr.root; // keys sit around A3–A4

  // structure: a soft intro and a breakdown without drums, and an outro fade
  const intro = inTrack < 2;
  const breakdown = inTrack >= 24 && inTrack < 28;
  const outro = inTrack >= TRACK_BARS - 2;

  // keys: the chord on 1 (rolled a little), sometimes again on the and-of-3
  chord.forEach((n, i) => keys(e, t + i * 0.014 + r() * 0.01, base + n, BEAT * 3.6, outro ? 0.6 : 0.9));
  if (r() < 0.45) chord.slice(1).forEach((n, i) => keys(e, step(t, 5) + i * 0.012, base + n, BEAT * 1.4, 0.55));

  // bass: the root, and a fifth or octave later in the bar
  if (!intro) {
    const root = 33 + tr.root + chord[0] - (chord[0] > 6 ? 12 : 0);
    bass(e, t, root, BEAT * 1.7);
    bass(e, step(t, 5), root + (r() < 0.5 ? 7 : 12), BEAT * 1.2);
  }

  // drums: boom-bap, swung
  if (!intro && !breakdown && !outro) {
    kick(e, step(t, 0));
    if (r() < 0.55) kick(e, step(t, 3), 0.7);
    kick(e, step(t, 5), 0.85);
    snare(e, step(t, 2));
    snare(e, step(t, 6));
    for (let s = 0; s < 8; s++) {
      if (!tr.busyHats && s % 2 && r() < 0.35) continue;
      hat(e, step(t, s), s % 2 ? 0.55 + r() * 0.2 : 0.9);
    }
  }

  // melody: a few chord tones up high, on some tracks, in the middle
  if (tr.melody && inTrack >= 8 && inTrack < 40 && !breakdown && r() < 0.6) {
    const notes = 2 + Math.floor(r() * 3);
    let s = Math.floor(r() * 3);
    for (let k = 0; k < notes && s < 8; k++) {
      const n = chord[Math.floor(r() * chord.length)] + 12;
      const len = BEAT * (0.6 + r() * 0.9);
      lead(e, step(t, s), base + n, len);
      s += 1 + Math.floor(r() * 3);
    }
  }
}

function schedule() {
  const e = engine;
  if (!e) return;
  const now = e.ctx.currentTime;
  for (;;) {
    const t = e.nextBar * BAR - e.wall0; // station bar → audio clock
    if (t > now + LOOKAHEAD) break;
    if (t > now - 0.05) playBar(e, e.nextBar, Math.max(t, now));
    e.nextBar++;
  }
}

// ── Public API ───────────────────────────────────────────────────────────────
export const lofi = {
  async play() {
    if (playing) return;
    if (!engine) engine = build();
    const e = engine;
    await e.ctx.resume();
    e.wall0 = Date.now() / 1000 - e.ctx.currentTime;
    e.nextBar = stationBar() + 1; // join the broadcast at the next bar
    const now = e.ctx.currentTime;
    e.out.gain.cancelScheduledValues(now);
    e.out.gain.setValueAtTime(e.out.gain.value, now);
    e.out.gain.linearRampToValueAtTime(0.6, now + 2.5);
    window.clearInterval(e.timer);
    e.timer = window.setInterval(schedule, 40);
    schedule();
    playing = true;
    current = trackAt(Math.floor(stationBar() / TRACK_BARS));
    emit();
  },
  stop() {
    if (!playing || !engine) return;
    const e = engine;
    const now = e.ctx.currentTime;
    e.out.gain.cancelScheduledValues(now);
    e.out.gain.setValueAtTime(e.out.gain.value, now);
    e.out.gain.linearRampToValueAtTime(0, now + 0.8);
    window.clearInterval(e.timer);
    window.setTimeout(() => {
      if (!playing) void e.ctx.suspend();
    }, 900);
    playing = false;
    emit();
  },
  toggle() {
    return playing ? lofi.stop() : lofi.play();
  },
  /** Loudness per band, 0–1, for a little equalizer. */
  levels(bands = 4): number[] {
    if (!engine || !playing) return Array(bands).fill(0);
    const a = engine.analyser;
    const d = new Uint8Array(a.frequencyBinCount);
    a.getByteFrequencyData(d);
    const per = Math.floor(d.length / bands);
    return Array.from({ length: bands }, (_, k) => {
      let m = 0;
      for (let i = k * per; i < (k + 1) * per; i++) m = Math.max(m, d[i]);
      return m / 255;
    });
  },
};

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Whether the radio is on, and what it's playing. */
export function useLofi() {
  const on = useSyncExternalStore(subscribe, () => playing);
  const track = useSyncExternalStore(subscribe, () => current);
  return { on, track };
}
