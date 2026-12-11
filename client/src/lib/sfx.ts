/**
 * Tiny chiptune sounds, synthesised with Web Audio (no files): a soft pluck
 * for each growth step, an arpeggio for a new stage, a chord when a session
 * completes. Quiet by design — this is a focus app. Muted from settings.
 */
import { useSessionStore } from '../stores/sessionStore';

let ctx: AudioContext | null = null;
const audio = () => {
  if (!useSessionStore.getState().sound) return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};

function tone(freq: number, at: number, len: number, type: OscillatorType, vol: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

/** A growth step: one quiet pluck, pitch rising with the tree. */
export function sfxGrow(growth: number) {
  tone(523 * Math.pow(2, Math.min(4, growth) / 6), 0, 0.12, 'triangle', 0.035);
}

/** A new stage: a rising four-note arpeggio. */
export function sfxStage(stage: number) {
  const root = [392, 440, 494, 523, 587][Math.max(0, Math.min(4, stage))];
  [1, 1.25, 1.5, 2].forEach((m, i) => tone(root * m, i * 0.08, 0.32, 'square', 0.03));
}

/** Session complete: a warm chord. */
export function sfxComplete() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.05, 0.9, 'triangle', 0.04));
}

/** Dialogue blip (one per few letters while Mio talks). */
export function sfxBlip() {
  tone(880 + Math.random() * 120, 0, 0.04, 'square', 0.012);
}
