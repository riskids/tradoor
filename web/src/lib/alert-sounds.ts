/// <reference lib="dom" />
/**
 * The sounds an alert plays when it fires, and for how long — TradingView's
 * "Play sound" with its sound and duration. Each is synthesised from a few
 * notes, so no audio file ships; the module loads when a sound is first wanted.
 */

/** One tone: when it starts in the pattern, its pitch, its length, its wave. */
type Note = [at: number, hz: number, secs: number, wave?: OscillatorType];

export interface Sound {
  id: string;
  label: string;
  /** Seconds from one playing to the next when it repeats. */
  period: number;
  notes: Note[];
}

/** The first is the default: the two tones every alert played before it could choose. */
export const SOUNDS: Sound[] = [
  { id: 'chime', label: 'Chime', period: 1, notes: [[0, 880, 0.16], [0.18, 1175, 0.16]] },
  { id: 'beep', label: 'Beep', period: 0.8, notes: [[0, 1000, 0.22, 'square']] },
  { id: 'bell', label: 'Bell', period: 1.6, notes: [[0, 660, 1.2], [0, 1320, 0.7], [0, 1980, 0.35]] },
  { id: 'ding-dong', label: 'Ding dong', period: 1.8, notes: [[0, 784, 0.7], [0.55, 622, 1]] },
  { id: 'pulse', label: 'Pulse', period: 1, notes: [[0, 1320, 0.08], [0.14, 1320, 0.08], [0.28, 1320, 0.08]] },
  { id: 'alarm', label: 'Alarm', period: 1.2, notes: [[0, 960, 0.18, 'square'], [0.2, 770, 0.18, 'square'], [0.4, 960, 0.18, 'square'], [0.6, 770, 0.18, 'square']] },
  { id: 'siren', label: 'Siren', period: 1.2, notes: [[0, 620, 0.3, 'sawtooth'], [0.25, 780, 0.3, 'sawtooth'], [0.5, 940, 0.3, 'sawtooth'], [0.75, 780, 0.3, 'sawtooth']] },
  { id: 'rise', label: 'Rise', period: 1, notes: [[0, 523, 0.14], [0.14, 659, 0.14], [0.28, 784, 0.14], [0.42, 1047, 0.45]] },
  { id: 'fall', label: 'Fall', period: 1, notes: [[0, 1047, 0.14], [0.14, 784, 0.14], [0.28, 659, 0.14], [0.42, 523, 0.45]] },
  { id: 'fanfare', label: 'Fanfare', period: 1.4, notes: [[0, 523, 0.12, 'square'], [0.14, 523, 0.12, 'square'], [0.28, 523, 0.12, 'square'], [0.42, 784, 0.7, 'square']] },
  { id: 'ring', label: 'Ring', period: 2, notes: [[0, 440, 0.4], [0, 480, 0.4], [0.5, 440, 0.4], [0.5, 480, 0.4]] },
  { id: 'buzzer', label: 'Buzzer', period: 1, notes: [[0, 220, 0.6, 'sawtooth']] },
  { id: 'klaxon', label: 'Klaxon', period: 1.2, notes: [[0, 440, 0.45, 'sawtooth'], [0.5, 440, 0.45, 'sawtooth']] },
];

/** How long a sound goes on, in seconds: TradingView's Once, 10 seconds, 30 seconds, Minute. */
export const DURATIONS: [secs: number, label: string][] = [
  [0, 'Once'],
  [10, '10 seconds'],
  [30, '30 seconds'],
  [60, '1 minute'],
];

/** The sound an id names; the default for none given or one this build does not know. */
export const soundOf = (id?: string | null): Sound => SOUNDS.find((s) => s.id === id) ?? SOUNDS[0]!;

/** Times a sound is played to fill `secs`: once at the least. */
export const repeats = (secs: number, period: number): number => Math.max(1, Math.ceil(secs / period));

let ctx: AudioContext | null = null;
let silence = (): void => {};

/** Ends the sound playing, if one is. */
export const stopSound = (): void => silence();

/**
 * Plays a sound, again and again for `secs` (once for 0); `'none'` plays
 * nothing. One that repeats ends at the next press anywhere on the page.
 */
export function playSound(id?: string | null, secs = 0): void {
  silence();
  if (id === 'none') return;
  try {
    ctx ??= new AudioContext();
    const c = ctx;
    void c.resume();
    const sound = soundOf(id);
    const out = c.createGain();
    // Notes that sound together add up: the compressor keeps the sum from clipping.
    out.connect(c.createDynamicsCompressor()).connect(c.destination);
    // A minute at the most, whatever a stored layout asks for: every second of it is notes queued.
    for (let r = 0; r < repeats(Math.min(+secs || 0, 60), sound.period); r++) {
      for (const [at, hz, len, wave] of sound.notes) {
        const start = c.currentTime + r * sound.period + at;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = wave ?? 'sine';
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0.0001, start);
        // A square or a saw is far louder to the ear than a sine at one level.
        const peak = wave ? 0.3 : 0.8;
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
        // Held at full for half the note: one that fades from its first instant is a tick.
        gain.gain.setValueAtTime(peak, start + len / 2);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + len);
        osc.connect(gain).connect(out);
        osc.start(start);
        osc.stop(start + len + 0.01);
      }
    }
    silence = () => {
      out.disconnect();
      removeEventListener('pointerdown', silence, true);
      silence = () => {};
    };
    if (secs > 0) addEventListener('pointerdown', silence, true);
  } catch {
    // No sound where the browser has none to give.
  }
}
