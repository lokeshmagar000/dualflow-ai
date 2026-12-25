/**
 * MOOD MUSIC: a background track that fits the feeling of the story.
 *
 * Everything is made by this code (no files, no licence, no Content ID claim), like the rest of sfx.ts.
 * Each mood has its own speed, chords and instruments. The melody is chosen by `seed` (the story), so two
 * videos with the same mood do not have the same tune. The same seed always gives the same track.
 * The track is stereo: the voice stays in the middle and the music opens to both sides.
 */
export const MUSIC_MOODS = ["mystery", "pride", "wonder", "calm", "tension", "sad"] as const;
export type MusicMood = (typeof MUSIC_MOODS)[number];

export interface Stereo {
  left: Float32Array;
  right: Float32Array;
}

const RATE = 44100;
const TAU = 2 * Math.PI;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

type Lead = "bell" | "flute" | "pluck" | "piano";
interface Recipe {
  bpm: number;
  /** One chord per bar (MIDI notes), played as a soft pad. */
  chords: number[][];
  /** Notes the melody may use (they fit every chord of this mood). */
  scale: number[];
  lead: Lead;
  /** Chance (0-1) of a melody note on each half beat. */
  busy: number;
  /** Beats (0-3.5) with a drum, and how loud. */
  drum: { beats: number[]; level: number; deep: boolean };
  /** Quiet shaker on every half beat. */
  shaker: number;
  /** Low repeating note on every half beat: builds tension. */
  pulse: number;
  pad: number;
}

const RECIPES: Record<MusicMood, Recipe> = {
  mystery: {
    bpm: 72, lead: "bell", busy: 0.22, shaker: 0, pulse: 0.05, pad: 0.075,
    chords: [[50, 57, 65], [50, 58, 65], [48, 55, 64], [50, 57, 62]],
    scale: [74, 77, 79, 81, 86], drum: { beats: [0], level: 0.3, deep: true },
  },
  pride: {
    bpm: 88, lead: "flute", busy: 0.42, shaker: 0.02, pulse: 0, pad: 0.085,
    chords: [[50, 57, 66], [57, 61, 64], [47, 54, 62], [55, 59, 62]],
    scale: [74, 76, 78, 81, 83, 86], drum: { beats: [0, 1.5, 2, 3], level: 0.34, deep: true },
  },
  wonder: {
    bpm: 106, lead: "pluck", busy: 0.62, shaker: 0.035, pulse: 0, pad: 0.05,
    chords: [[48, 55, 64], [50, 57, 66], [52, 59, 67], [55, 62, 71]],
    scale: [67, 71, 74, 76, 79, 83], drum: { beats: [0, 2], level: 0.24, deep: false },
  },
  calm: {
    bpm: 78, lead: "flute", busy: 0.3, shaker: 0, pulse: 0, pad: 0.08,
    chords: [[55, 62, 71], [52, 59, 67], [48, 55, 64], [50, 57, 66]],
    scale: [74, 76, 79, 81, 83], drum: { beats: [], level: 0, deep: false },
  },
  tension: {
    bpm: 112, lead: "bell", busy: 0.12, shaker: 0.025, pulse: 0.13, pad: 0.06,
    chords: [[52, 59, 64], [52, 60, 64], [50, 57, 65], [51, 58, 63]],
    scale: [76, 79, 81, 83], drum: { beats: [0, 0.5, 2, 3.5], level: 0.3, deep: true },
  },
  sad: {
    bpm: 66, lead: "piano", busy: 0.4, shaker: 0, pulse: 0, pad: 0.07,
    chords: [[57, 60, 64], [53, 60, 65], [48, 55, 64], [55, 59, 62]],
    scale: [69, 72, 74, 76, 79, 81], drum: { beats: [], level: 0, deep: false },
  },
};

/** Fixed "random" numbers 0-1 (mulberry32): the same seed always gives the same tune. */
function randomFrom(seed: string): () => number {
  let a = 2166136261;
  for (const ch of seed) a = Math.imul(a ^ ch.codePointAt(0)!, 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One melody note: value at `t` seconds after it starts. `len` = how long it is held. */
function leadSound(kind: Lead, f: number, t: number, len: number, breath: number): number {
  const w = TAU * f * t;
  if (kind === "bell") return Math.exp(-t * 2.2) * (Math.sin(w) + 0.4 * Math.sin(w * 2.76) * Math.exp(-t * 5)) * 0.5;
  if (kind === "pluck") return Math.exp(-t * 6) * (Math.sin(w) + 0.35 * Math.sin(2 * w) + 0.12 * Math.sin(3 * w)) * 0.6;
  if (kind === "piano") return Math.exp(-t * 2.4) * (Math.sin(w) + 0.45 * Math.sin(2 * w) * Math.exp(-t * 2) + 0.18 * Math.sin(3 * w) * Math.exp(-t * 4)) * 0.55;
  // A bamboo flute (bansuri): slow start, a little vibrato that grows, and some breath.
  const shape = Math.min(1, t / 0.09) * Math.min(1, Math.max(0, (len + 0.25 - t) / 0.25));
  const vibrato = 0.012 * Math.min(1, t / 0.5) * Math.sin(TAU * 5.2 * t) * f * 0.16;
  return shape * (Math.sin(w + vibrato) + 0.18 * Math.sin(2 * w) + 0.05 * breath) * 0.42;
}

/** A simple room (4 echoes that feed back). `offset` makes left and right different, so it sounds wide. */
function addRoom(x: Float32Array, amount: number, offset: number): void {
  const wet = new Float32Array(x.length);
  for (const [k, ms] of [31, 43, 59, 71].entries()) {
    const d = Math.round(((ms + offset * (k + 1)) / 1000) * RATE);
    const line = new Float32Array(d);
    let low = 0;
    for (let i = 0; i < x.length; i++) {
      const back = line[i % d]!;
      low += 0.35 * (back - low); // each echo is a little darker
      line[i % d] = x[i]! + low * 0.78;
      wet[i]! += back * 0.25;
    }
  }
  for (let i = 0; i < x.length; i++) x[i]! += wet[i]! * amount;
}

/** The whole track. `seed` = the story (any text). */
export function moodMusic(mood: MusicMood, seconds: number, seed = ""): Stereo {
  const r = RECIPES[mood];
  const n = Math.max(1, Math.round(RATE * seconds));
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const random = randomFrom(`${mood}:${seed}`);
  const beat = 60 / r.bpm;
  const bar = beat * 4;
  const bars = Math.ceil(seconds / bar);
  /** Add a sound that starts at `at` seconds, placed at `pan` (-1 left, 1 right). */
  const play = (at: number, len: number, pan: number, level: number, sound: (t: number) => number) => {
    const from = Math.round(at * RATE);
    const to = Math.min(n, from + Math.round(len * RATE));
    const l = level * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const g = level * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    for (let i = Math.max(0, from); i < to; i++) {
      const s = sound((i - from) / RATE);
      left[i]! += s * l;
      right[i]! += s * g;
    }
  };

  // Phrase of 2 bars, repeated with small changes: sounds composed, not random.
  const steps = 16;
  const phrase = Array.from({ length: steps }, (_, i) => (random() < r.busy * (i % 2 ? 0.7 : 1.3) ? Math.floor(random() * r.scale.length) : -1));
  if (phrase.every((p) => p < 0)) phrase[2] = 1;
  const start = Math.floor(random() * 2) * 2; // which chord comes first

  for (let b = 0; b < bars; b++) {
    const at = b * bar;
    const chord = r.chords[(b + start) % 4]!;
    // Pad: each note twice, a little out of tune, one on each side.
    for (const note of chord) {
      for (const side of [-1, 1]) {
        const f = hz(note) * (1 + side * 0.0017);
        play(at - 0.3, bar + 0.9, side * 0.75, r.pad, (t) => {
          const shape = Math.min(1, t / 0.6) * Math.min(1, Math.max(0, (bar + 0.9 - t) / 0.6));
          return shape * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t) + 0.12 * Math.sin(TAU * f * 3 * t));
        });
      }
    }
    // Bass, with a second harmonic so a phone speaker can play it too.
    const low = hz(chord[0]! - 12);
    play(at, bar, 0, 0.13, (t) => Math.min(1, t / 0.02) * Math.exp(-t * 0.9) * (Math.sin(TAU * low * t) + 0.5 * Math.sin(TAU * low * 2 * t)));
    for (const when of r.drum.beats) {
      play(at + when * beat, 0.7, 0, r.drum.level * (when === 0 ? 1 : 0.6), (t) =>
        r.drum.deep
          ? Math.sin(TAU * (58 * t + 2.2 * (1 - Math.exp(-t * 22)))) * Math.exp(-t * 7)
          : Math.sin(TAU * (52 * t + 1.6 * (1 - Math.exp(-t * 35)))) * Math.exp(-t * 14),
      );
    }
    for (let h = 0; h < 8; h++) {
      const when = at + (h * beat) / 2;
      if (r.shaker) play(when, 0.09, h % 2 ? 0.5 : -0.5, r.shaker * (h % 2 ? 1 : 0.6), (t) => (random() * 2 - 1) * Math.exp(-t * 55));
      if (r.pulse) play(when, beat / 2, 0, r.pulse * (h % 4 === 0 ? 1.2 : 0.8), (t) => Math.min(1, t / 0.008) * Math.exp(-t * 9) * (Math.sin(TAU * low * 2 * t) + 0.4 * Math.sin(TAU * low * 4 * t)));
    }
  }
  for (let i = 0; i < Math.ceil(seconds / (beat / 2)); i++) {
    let pick = phrase[i % steps]!;
    if (pick < 0) continue;
    if (Math.floor(i / steps) % 2 === 1 && i % steps > 10) pick = (pick + 1) % r.scale.length; // a small answer to the first phrase
    const len = beat * (r.lead === "flute" ? 0.9 : 0.5);
    const f = hz(r.scale[pick]!);
    play((i * beat) / 2, r.lead === "flute" ? len + 0.25 : 1.6, i % 2 ? 0.35 : -0.35, 0.13, (t) => leadSound(r.lead, f, t, len, r.lead === "flute" ? random() * 2 - 1 : 0));
  }

  addRoom(left, 0.5, 0);
  addRoom(right, 0.5, 1.7);

  // The same loudness for every mood, a gentle limiter, and a soft start and end.
  let power = 0;
  for (let i = 0; i < n; i++) power += left[i]! ** 2 + right[i]! ** 2;
  const gain = 0.14 / Math.max(1e-6, Math.sqrt(power / (2 * n)));
  const fade = Math.min(Math.round(RATE * 0.6), Math.floor(n / 2));
  for (const side of [left, right]) {
    for (let i = 0; i < n; i++) {
      const edge = Math.min(1, i / fade, (n - 1 - i) / fade);
      side[i] = Math.tanh(side[i]! * gain) * edge;
    }
  }
  return { left, right };
}

/** Stereo samples (-1..1) -> a 16-bit WAV file. */
export function toStereoWav({ left, right }: Stereo): Buffer {
  const data = Buffer.alloc(left.length * 4);
  const pcm = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < left.length; i++) {
    data.writeInt16LE(pcm(left[i]!), i * 4);
    data.writeInt16LE(pcm(right[i]!), i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(RATE, 24);
  h.writeUInt32LE(RATE * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
