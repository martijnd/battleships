import { ref, watch } from "vue";

/**
 * Sound effects, synthesised with the Web Audio API: no audio files to load
 * or license. Browsers only allow audio after the player has interacted with
 * the page, so the audio context is created on the first tap or key press.
 */

export type Sound =
  | "launch" // a shell leaves the gun
  | "miss" // splash
  | "hit" // explosion
  | "sink" // a ship goes under
  | "place" // a ship clicks into the pegboard
  | "pick" // a ship is lifted off the board
  | "turn" // it's your move
  | "win"
  | "lose";

const MUTE_KEY = "battleships:muted";

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Whether sound is off. Remembered per browser. */
export const muted = ref(readMuted());
watch(muted, (value) => {
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* private mode etc: the choice just isn't remembered */
  }
});

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Input of the shared reverb: a send, so sounds sit in the same open space. */
let reverb: GainNode | null = null;
let white: AudioBuffer | null = null;
/** Brown noise: most of its energy is low, like a rumble. */
let brown: AudioBuffer | null = null;
let grit: Float32Array | null = null;

function unlock() {
  if (ctx || typeof AudioContext === "undefined") return;
  ctx = new AudioContext();
  const rate = ctx.sampleRate;

  // A limiter at the end, so stacked blasts get louder without distorting.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.25;
  // Make up the level the limiter takes off; peaks then land around -2 dB.
  const makeup = ctx.createGain();
  makeup.gain.value = 1.7;
  limiter.connect(makeup);
  makeup.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(limiter);

  // Two seconds of noise, reused by every sound (started at a random offset).
  white = ctx.createBuffer(1, rate * 2, rate);
  brown = ctx.createBuffer(1, rate * 2, rate);
  const w = white.getChannelData(0);
  const b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < w.length; i++) {
    w[i] = Math.random() * 2 - 1;
    last = (last + 0.02 * w[i]) / 1.02;
    b[i] = last * 3.5;
  }

  // Reverb from a synthetic impulse: decaying stereo noise, like open water.
  const seconds = 2.4;
  const impulse = ctx.createBuffer(2, rate * seconds, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
  }
  const convolver = ctx.createConvolver();
  convolver.buffer = impulse;
  reverb = ctx.createGain();
  reverb.gain.value = 0.5;
  reverb.connect(convolver);
  convolver.connect(master);

  // Soft clipping curve that gives the blast its grit.
  grit = new Float32Array(1024);
  for (let i = 0; i < grit.length; i++) {
    const x = (i / (grit.length - 1)) * 2 - 1;
    grit[i] = Math.tanh(x * 4);
  }
}

if (typeof window !== "undefined") {
  for (const event of ["pointerdown", "keydown"] as const) {
    window.addEventListener(event, unlock, { once: true, capture: true });
  }
}

// ---------------------------------------------------------------- building blocks

interface Shape {
  at: number;
  /** Seconds until it has faded out. */
  length: number;
  peak: number;
  /** Seconds to reach the peak. */
  attack?: number;
  /** How much goes to the reverb (0 = dry only). */
  space?: number;
}

/** A gain envelope (quick attack, exponential decay) wired to the output and reverb. */
function envelope({ at, length, peak, attack = 0.005, space = 0 }: Shape) {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  g.connect(master!);
  if (space > 0) {
    const send = ctx!.createGain();
    send.gain.value = space;
    g.connect(send);
    send.connect(reverb!);
  }
  return g;
}

/** A tone that glides from `from` to `to` Hz. */
function tone(type: OscillatorType, from: number, to: number, shape: Shape) {
  const osc = ctx!.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, shape.at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, shape.at + shape.length);
  osc.connect(envelope(shape));
  osc.start(shape.at);
  osc.stop(shape.at + shape.length + 0.05);
}

interface NoiseOptions extends Shape {
  filter: BiquadFilterType;
  /** Filter frequency at the start and end of the sweep, in Hz. */
  from: number;
  to?: number;
  /** Seconds the sweep takes (defaults to the whole length). */
  sweep?: number;
  q?: number;
  colour?: "white" | "brown";
  distort?: boolean;
}

/** A burst of filtered noise. */
function noise(o: NoiseOptions) {
  const src = ctx!.createBufferSource();
  src.buffer = o.colour === "brown" ? brown : white;
  src.loop = true;
  const f = ctx!.createBiquadFilter();
  f.type = o.filter;
  f.Q.value = o.q ?? 0.7;
  f.frequency.setValueAtTime(o.from, o.at);
  if (o.to && o.to !== o.from) f.frequency.exponentialRampToValueAtTime(o.to, o.at + (o.sweep ?? o.length));
  src.connect(f);
  let out: AudioNode = f;
  if (o.distort) {
    const shaper = ctx!.createWaveShaper();
    shaper.curve = grit;
    shaper.oversample = "2x";
    f.connect(shaper);
    out = shaper;
  }
  out.connect(envelope(o));
  src.start(o.at, Math.random() * 1.5);
  src.stop(o.at + o.length + 0.05);
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

// ---------------------------------------------------------------- the sounds

const sounds: Record<Sound, (t: number) => void> = {
  launch(t) {
    tone("sine", 140, 45, { at: t, length: 0.28, peak: 0.7 });
    noise({ filter: "lowpass", from: 1800, to: 300, at: t, length: 0.18, peak: 0.35, attack: 0.01, space: 0.2 });
  },

  /** Shell hits the water: slap, a whump of displaced water, spray, and droplets falling back. */
  miss(t) {
    noise({ filter: "bandpass", from: 1400, to: 600, q: 0.9, at: t, length: 0.12, peak: 1, attack: 0.002, space: 0.2 });
    tone("sine", 170, 55, { at: t, length: 0.18, peak: 0.7 });
    noise({ filter: "lowpass", colour: "brown", from: 500, to: 120, at: t, length: 0.4, peak: 0.8, attack: 0.01 });
    // Spray: a bright hiss that darkens as the column collapses.
    noise({ filter: "bandpass", from: 6000, to: 2000, q: 0.6, at: t + 0.01, length: 1.1, peak: 0.65, attack: 0.03, space: 0.3 });
    // Water raining back down onto the surface.
    noise({ filter: "highpass", from: 2500, at: t + 0.18, length: 1.0, peak: 0.25, attack: 0.25, space: 0.3 });
    // Droplets: water drops ring with a quick upward glide ("bloop").
    for (let i = 0; i < 18; i++) {
      const f = rand(500, 1900);
      tone("sine", f, f * rand(1.8, 2.6), { at: t + rand(0.12, 1.0), length: rand(0.03, 0.07), peak: rand(0.04, 0.12) });
    }
  },

  /** Shell hits a ship: crack, a gritty blast, a deep thump, rumble and falling debris. */
  hit(t) {
    noise({ filter: "highpass", from: 1800, at: t, length: 0.06, peak: 0.9, attack: 0.001, space: 0.4 });
    noise({ filter: "lowpass", from: 4000, to: 180, sweep: 0.35, at: t, length: 0.75, peak: 1, attack: 0.004, space: 0.6, distort: true });
    tone("sine", 75, 28, { at: t, length: 0.9, peak: 1 });
    noise({ filter: "lowpass", colour: "brown", from: 320, to: 70, at: t + 0.04, length: 3, peak: 0.9, attack: 0.08, space: 0.9 });
    // Secondary rumble that swells in a moment later, so the blast rolls on.
    noise({ filter: "lowpass", colour: "brown", from: 220, to: 60, at: t + 0.25, length: 2.6, peak: 0.45, attack: 0.35, space: 0.9 });
    // Debris: short, bright crackles scattered over the first second.
    for (let i = 0; i < 16; i++) {
      const f = rand(1500, 4500);
      noise({ filter: "bandpass", from: f, q: 2, at: t + rand(0.08, 1.0), length: rand(0.02, 0.05), peak: rand(0.12, 0.32), attack: 0.001, space: 0.3 });
    }
  },

  sink(t) {
    noise({ filter: "lowpass", colour: "brown", from: 500, to: 90, at: t, length: 2, peak: 0.6, attack: 0.1, space: 0.5 });
    tone("sine", 70, 38, { at: t, length: 1.8, peak: 0.35 });
    // Bubbles: short rising blips.
    for (let i = 0; i < 9; i++) {
      const f = rand(260, 680);
      tone("sine", f, f * 1.8, { at: t + 0.25 + i * 0.17 + rand(0, 0.08), length: 0.07, peak: 0.16 });
    }
  },
  place(t) {
    tone("triangle", 1900, 1400, { at: t, length: 0.03, peak: 0.35 });
    tone("triangle", 950, 700, { at: t + 0.02, length: 0.05, peak: 0.3 });
  },
  pick(t) {
    tone("triangle", 1300, 1900, { at: t, length: 0.04, peak: 0.25 });
  },
  turn(t) {
    tone("sine", 880, 880, { at: t, length: 0.18, peak: 0.25 });
    tone("sine", 1320, 1320, { at: t + 0.12, length: 0.3, peak: 0.25 });
  },
  win(t) {
    [523, 659, 784, 1047].forEach((f, i) =>
      tone("triangle", f, f, { at: t + i * 0.13, length: i === 3 ? 0.6 : 0.16, peak: 0.35 })
    );
  },
  lose(t) {
    [392, 330, 262, 196].forEach((f, i) =>
      tone("triangle", f, f * 0.98, { at: t + i * 0.22, length: i === 3 ? 0.8 : 0.24, peak: 0.3 })
    );
  },
};

/** Play a sound now. Does nothing when muted or before the first interaction. */
export function play(sound: Sound) {
  if (muted.value || !ctx || !master) return;
  if (ctx.state === "suspended") void ctx.resume();
  sounds[sound](ctx.currentTime + 0.01);
}
