/**
 * Interface sounds, written as notes and rendered to audio on the device, so
 * there are no files to copy and every value is yours to edit.
 */
export type SoundCue =
  | "hello"
  | "goodbye"
  | "mute"
  | "unmute"
  | "send"
  | "stop"
  | "tick"
  | "undo"
  | "away"
  | "card"
  | "done";
export type Goodbye = "soft" | "wood" | "glass";
/** What components need to make sound. `useInterfaceSounds` returns one. */
export type SoundPlayer = { play: (cue: SoundCue) => void };

type Note = {
  /** Hertz. */
  pitch: number;
  /** Where the pitch glides to. */
  glide?: number;
  startMs?: number;
  lengthMs: number;
  /** 0 to 1. Keep these low: cues should never startle anyone. */
  level: number;
  attackMs?: number;
};
type Air = {
  startMs?: number;
  lengthMs: number;
  level: number;
  from: number;
  to: number;
};
export type CueScore = { notes: Note[]; air?: Air[] };

export const goodbyes: Record<Goodbye, CueScore> = {
  soft: {
    notes: [
      { pitch: 493.9, lengthMs: 750, level: 0.1, attackMs: 30 },
      { pitch: 329.6, startMs: 170, lengthMs: 1250, level: 0.12, attackMs: 30 },
      { pitch: 164.8, startMs: 170, lengthMs: 1300, level: 0.05, attackMs: 50 },
    ],
  },
  wood: {
    notes: [587.3, 440, 293.7].flatMap((pitch, index) => [
      {
        pitch,
        startMs: index * 133,
        lengthMs: 380,
        level: 0.15,
        attackMs: 3,
      },
      {
        pitch: pitch * 3.93,
        startMs: index * 133,
        lengthMs: 70,
        level: 0.03,
        attackMs: 2,
      },
    ]),
  },
  glass: {
    notes: [880, 659.3].flatMap((pitch, index) => [
      {
        pitch,
        startMs: index * 150,
        lengthMs: 1500,
        level: 0.06,
        attackMs: 6,
      },
      {
        pitch: pitch * 2.76,
        startMs: index * 150,
        lengthMs: 700,
        level: 0.013,
        attackMs: 3,
      },
      {
        pitch: pitch * 5.4,
        startMs: index * 150,
        lengthMs: 250,
        level: 0.005,
        attackMs: 2,
      },
    ]),
  },
};

export const cues: Record<Exclude<SoundCue, "goodbye">, CueScore> = {
  hello: {
    notes: [
      { pitch: 392, lengthMs: 550, level: 0.09 },
      { pitch: 587.3, startMs: 130, lengthMs: 800, level: 0.1 },
      { pitch: 1174.7, startMs: 130, lengthMs: 500, level: 0.012 },
    ],
  },
  mute: { notes: [{ pitch: 392, glide: 311, lengthMs: 160, level: 0.08 }] },
  unmute: { notes: [{ pitch: 311, glide: 392, lengthMs: 180, level: 0.08 }] },
  send: {
    notes: [{ pitch: 440, glide: 740, lengthMs: 200, level: 0.08 }],
    air: [{ lengthMs: 220, level: 0.03, from: 700, to: 2600 }],
  },
  stop: { notes: [{ pitch: 330, glide: 247, lengthMs: 200, level: 0.09 }] },
  tick: {
    notes: [
      { pitch: 1900, lengthMs: 35, level: 0.05, attackMs: 1 },
      { pitch: 240, lengthMs: 50, level: 0.05, attackMs: 1 },
    ],
  },
  undo: {
    notes: [
      { pitch: 330, lengthMs: 160, level: 0.08 },
      { pitch: 494, startMs: 90, lengthMs: 500, level: 0.09 },
    ],
  },
  away: {
    notes: [
      { pitch: 587, glide: 880, startMs: 200, lengthMs: 600, level: 0.04 },
    ],
    air: [{ lengthMs: 600, level: 0.07, from: 400, to: 3400 }],
  },
  card: {
    notes: [],
    air: [{ lengthMs: 90, level: 0.05, from: 2600, to: 1300 }],
  },
  done: {
    notes: [
      { pitch: 523.3, lengthMs: 400, level: 0.06 },
      { pitch: 659.3, startMs: 90, lengthMs: 450, level: 0.06 },
      { pitch: 784, startMs: 180, lengthMs: 800, level: 0.06 },
    ],
  },
};

export const sampleRate = 22_050;

/** Renders a score to samples between -1 and 1. */
export function renderCue(score: CueScore): Float32Array {
  const { notes, air = [] } = score;
  const endMs = [...notes, ...air].reduce(
    (latest, part) => Math.max(latest, (part.startMs ?? 0) + part.lengthMs),
    0,
  );
  const output = new Float32Array(Math.ceil((endMs / 1000) * sampleRate) + 64);
  for (const note of notes) {
    const { pitch, glide = pitch, lengthMs, level, attackMs = 12 } = note;
    const from = Math.round(((note.startMs ?? 0) / 1000) * sampleRate);
    const count = Math.round((lengthMs / 1000) * sampleRate);
    const attack = Math.max(1, (attackMs / 1000) * sampleRate);
    // Falls to a thousandth by the end, the way a struck object fades.
    const decay = Math.log(1000) / Math.max(1, count - attack);
    let phase = 0;
    for (let index = 0; index < count; index += 1) {
      const slide = Math.min(1, index / (count * 0.7));
      phase +=
        (2 * Math.PI * pitch * Math.pow(glide / pitch, slide)) / sampleRate;
      const envelope =
        index < attack ? index / attack : Math.exp(-(index - attack) * decay);
      output[from + index]! += Math.sin(phase) * envelope * level;
    }
  }
  let seed = 48_271;
  for (const breath of air) {
    const from = Math.round(((breath.startMs ?? 0) / 1000) * sampleRate);
    const count = Math.round((breath.lengthMs / 1000) * sampleRate);
    let low = 0;
    let band = 0;
    for (let index = 0; index < count; index += 1) {
      const at = index / count;
      seed = (seed * 16_807) % 2_147_483_647;
      const input = (seed / 2_147_483_647) * 2 - 1;
      const cutoff = breath.from * Math.pow(breath.to / breath.from, at);
      const tune = 2 * Math.sin((Math.PI * cutoff) / sampleRate);
      low += tune * band;
      band += tune * (input - low - band * 0.9);
      output[from + index]! += band * Math.sin(Math.PI * at) * breath.level;
    }
  }
  return output;
}

const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let index = 0; index < bytes.length; index += 3) {
    const left = bytes.length - index;
    const value =
      (bytes[index]! << 16) |
      ((bytes[index + 1] ?? 0) << 8) |
      (bytes[index + 2] ?? 0);
    parts.push(
      alphabet[value >> 18]! +
        alphabet[(value >> 12) & 63]! +
        (left > 1 ? alphabet[(value >> 6) & 63]! : "=") +
        (left > 2 ? alphabet[value & 63]! : "="),
    );
  }
  return parts.join("");
}

/** Wraps samples in a 16-bit mono WAV that audio players can open directly. */
export function toWavUri(samples: Float32Array): string {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const word = (at: number, text: string) => {
    for (let index = 0; index < text.length; index += 1)
      bytes[at + index] = text.charCodeAt(index);
  };
  word(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => {
    const safe = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + index * 2, Math.round(safe * 32_767), true);
  });
  return `data:audio/wav;base64,${toBase64(bytes)}`;
}
