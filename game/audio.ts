import type { WeaponId } from "./arsenal";

/**
 * All audio is synthesised into sample buffers once, then played back. Impacts
 * and mechanisms are built from filtered noise and very short resonances, with
 * a shared room reverb, so nothing sounds like a beep or a whistle.
 */
export class Sound {
  private context: AudioContext | null = null;
  private input: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private readonly bank = new Map<string, AudioBuffer[]>();
  private volume = 0.6;

  /** Must be called from a user gesture. */
  unlock() {
    if (!this.context) {
      const context = new AudioContext();
      this.context = context;
      // The compressor keeps rapid fire from clipping.
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 6;
      compressor.release.value = 0.12;
      this.input = context.createGain();
      this.input.gain.value = this.volume;
      this.input.connect(compressor).connect(context.destination);
      this.reverb = context.createConvolver();
      this.reverb.buffer = roomImpulse(context);
      this.reverb.connect(this.input);
      this.build(context.sampleRate);
    }
    if (this.context.state === "suspended") void this.context.resume();
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.input) this.input.gain.value = volume;
  }

  /** The motor and barrels of a rotary gun coming up to speed. */
  spinUp() {
    this.play("spin", { gain: 0.4, vary: 0.03 });
  }

  shot(weapon: WeaponId) {
    // Many overlapping shots, so each one is quieter.
    this.play(weapon, {
      gain: weapon === "minigun" ? 0.55 : 0.8,
      wet: weapon === "sniper" || weapon === "shotgun" ? 0.4 : 0.22,
      vary: 0.04,
    });
  }

  /** Farther shots are quieter, duller and more reverberant. */
  enemyShot(distance: number, weapon: WeaponId = "rifle") {
    this.play(weapon, {
      gain: 0.45 * Math.max(0.15, 1 - distance / 45),
      wet: Math.min(0.7, 0.2 + distance / 60),
      lowpass: Math.max(900, 6500 - distance * 170),
      vary: 0.08,
    });
  }

  casing() {
    this.play("casing", {
      gain: 0.12,
      wet: 0.1,
      vary: 0.15,
      delay: Math.random() * 0.05,
    });
  }

  footstep() {
    this.play("step", { gain: 0.35, wet: 0.12, vary: 0.1 });
  }

  slide() {
    this.play("slide", { gain: 0.5, wet: 0.1, vary: 0.06 });
  }

  land(impact: number) {
    this.play("land", {
      gain: Math.min(0.8, impact * 0.09),
      wet: 0.15,
      vary: 0.05,
    });
  }

  empty() {
    this.play("click", { gain: 0.4 });
  }

  /** Magazine out, magazine in, then the action, spread over the reload time. */
  reload(seconds: number) {
    this.play("magOut", { gain: 0.5, delay: seconds * 0.1 });
    this.play("magIn", { gain: 0.65, delay: seconds * 0.55 });
    this.play("rack", { gain: 0.6, delay: seconds * 0.8 });
  }

  shell() {
    this.play("shell", { gain: 0.55, delay: 0.22, vary: 0.07 });
  }

  hit() {
    this.play("hit", { gain: 0.35, vary: 0.05 });
  }

  headshot() {
    this.play("headshot", { gain: 0.5, wet: 0.1 });
  }

  kill() {
    this.play("kill", { gain: 0.55, delay: 0.05 });
  }

  hurt() {
    this.play("hurt", { gain: 0.7, vary: 0.1 });
  }

  start() {
    this.play("horn", { gain: 0.3, wet: 0.2 });
  }

  end() {
    this.play("horn", { gain: 0.35, wet: 0.3, rate: 0.7 });
  }

  explosion(distance: number) {
    this.play("boom", {
      gain: Math.max(0.2, 1 - distance / 40),
      wet: 0.45,
      lowpass: Math.max(700, 8000 - distance * 220),
      vary: 0.08,
    });
  }

  /** Cloth and air: climbing, vaulting, swinging. */
  whoosh() {
    this.play("slide", { gain: 0.25, rate: 2.1, vary: 0.1 });
  }

  pickup() {
    this.play("magIn", { gain: 0.5, rate: 1.35 });
  }

  dispose() {
    void this.context?.close();
    this.context = null;
    this.bank.clear();
  }

  private play(
    name: string,
    {
      gain = 1,
      wet = 0,
      vary = 0,
      rate = 1,
      delay = 0,
      lowpass = 0,
    }: {
      gain?: number;
      wet?: number;
      vary?: number;
      rate?: number;
      delay?: number;
      lowpass?: number;
    },
  ) {
    const takes = this.bank.get(name);
    if (!this.context || !this.input || !this.reverb || !takes) return;
    const source = this.context.createBufferSource();
    source.buffer = takes[Math.floor(Math.random() * takes.length)];
    source.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);

    const level = this.context.createGain();
    level.gain.value = gain;
    let head: AudioNode = source;
    if (lowpass) {
      const filter = this.context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = lowpass;
      head = source.connect(filter);
    }
    head.connect(level).connect(this.input);
    if (wet) {
      const send = this.context.createGain();
      send.gain.value = wet;
      level.connect(send).connect(this.reverb);
    }
    source.start(this.context.currentTime + delay);
  }

  /** Renders every sound, with a few takes of those that repeat quickly. */
  private build(rate: number) {
    const add = (
      name: string,
      seconds: number,
      takes: number,
      design: (tape: Tape) => void,
    ) => {
      const buffers = Array.from({ length: takes }, () => {
        const tape = new Tape(rate, seconds);
        design(tape);
        const buffer = this.context!.createBuffer(1, tape.data.length, rate);
        buffer.copyToChannel(tape.finish(), 0);
        return buffer;
      });
      this.bank.set(name, buffers);
    };

    /** A gunshot: supersonic crack, pressure thump, gas blast and tail. */
    const gun = (
      name: string,
      seconds: number,
      crack: number,
      blast: { low: number; high: number; decay: number },
      thump: { from: number; to: number; decay: number; gain: number },
      tail: number,
    ) =>
      add(name, seconds, 3, (tape) => {
        tape.noise({ gain: 1.3, high: 1500, low: 11000, decay: crack });
        tape.noise({
          gain: 1,
          high: blast.low,
          low: blast.high,
          decay: blast.decay,
        });
        tape.thump(thump);
        tape.noise({
          gain: 0.22,
          high: 90,
          low: 1100,
          decay: tail,
          at: 0.012,
          attack: 0.008,
        });
        // The action cycling just after the shot
        tape.clack(0.05, 0.09, 2600);
        tape.drive(2.2);
      });

    gun(
      "rifle",
      0.9,
      0.012,
      { low: 180, high: 3200, decay: 0.055 },
      { from: 170, to: 48, decay: 0.06, gain: 1 },
      0.2,
    );
    gun(
      "smg",
      0.6,
      0.008,
      { low: 350, high: 4200, decay: 0.035 },
      { from: 230, to: 80, decay: 0.035, gain: 0.65 },
      0.12,
    );
    gun(
      "shotgun",
      1.3,
      0.022,
      { low: 70, high: 2400, decay: 0.13 },
      { from: 120, to: 32, decay: 0.15, gain: 1.4 },
      0.32,
    );
    gun(
      "sniper",
      1.8,
      0.02,
      { low: 100, high: 3600, decay: 0.1 },
      { from: 140, to: 28, decay: 0.19, gain: 1.4 },
      0.55,
    );
    gun(
      "pistol",
      0.7,
      0.009,
      { low: 420, high: 4800, decay: 0.038 },
      { from: 280, to: 95, decay: 0.03, gain: 0.6 },
      0.13,
    );

    gun(
      "minigun",
      0.35,
      0.007,
      { low: 220, high: 3600, decay: 0.028 },
      { from: 200, to: 65, decay: 0.028, gain: 0.8 },
      0.07,
    );
    // Barrels ticking round faster and faster over a low motor grind.
    add("spin", 0.7, 2, (tape) => {
      tape.noise({ gain: 0.35, high: 80, low: 700, decay: 0.3, attack: 0.25 });
      for (
        let at = 0, gap = 0.1;
        at < 0.62;
        at += gap, gap = Math.max(0.028, gap * 0.82)
      ) {
        tape.clack(at, 0.22 + at * 0.3, 1300);
      }
    });

    // Brass on concrete: a few dry ticks, each only milliseconds long.
    add("casing", 0.3, 4, (tape) => {
      let at = 0;
      for (let bounce = 0; bounce < 3; bounce++) {
        const level = 1 / (bounce + 1);
        tape.noise({
          at,
          gain: level * 0.6,
          high: 3500,
          low: 9000,
          decay: 0.0025,
        });
        tape.ring(at, [3900, 5700, 8300], 0.006, level * 0.25);
        at += 0.05 + Math.random() * 0.04;
      }
    });
    add("step", 0.25, 5, (tape) => {
      tape.thump({ from: 110, to: 50, decay: 0.025, gain: 0.8 });
      tape.noise({ gain: 0.5, high: 120, low: 900, decay: 0.03 });
      tape.noise({
        at: 0.018,
        gain: 0.18,
        high: 1200,
        low: 4500,
        decay: 0.025,
        attack: 0.008,
      });
    });
    add("slide", 0.8, 3, (tape) => {
      tape.noise({
        gain: 0.8,
        high: 160,
        low: 1600,
        decay: 0.26,
        attack: 0.05,
      });
      tape.noise({
        gain: 0.25,
        high: 1800,
        low: 5000,
        decay: 0.2,
        attack: 0.03,
      });
      tape.thump({ from: 120, to: 45, decay: 0.05, gain: 0.7 });
    });
    add("land", 0.4, 3, (tape) => {
      tape.thump({ from: 120, to: 38, decay: 0.07, gain: 1.2 });
      tape.noise({ gain: 0.7, high: 90, low: 1400, decay: 0.05 });
      tape.clack(0.035, 0.12, 1700);
    });
    add("click", 0.15, 1, (tape) => tape.clack(0, 0.8, 2900));
    add("magOut", 0.35, 2, (tape) => {
      tape.clack(0, 0.8, 2100);
      tape.noise({
        at: 0.04,
        gain: 0.25,
        high: 700,
        low: 3000,
        decay: 0.05,
        attack: 0.02,
      });
    });
    add("magIn", 0.35, 2, (tape) => {
      tape.noise({
        gain: 0.25,
        high: 700,
        low: 3200,
        decay: 0.03,
        attack: 0.02,
      });
      tape.clack(0.07, 1, 1500);
      tape.thump({ at: 0.07, from: 220, to: 90, decay: 0.025, gain: 0.6 });
    });
    add("rack", 0.4, 2, (tape) => {
      tape.clack(0, 0.7, 2500);
      tape.noise({
        at: 0.02,
        gain: 0.3,
        high: 900,
        low: 4200,
        decay: 0.04,
        attack: 0.02,
      });
      tape.clack(0.12, 1, 1900);
    });
    add("shell", 0.3, 3, (tape) => {
      tape.noise({
        gain: 0.3,
        high: 500,
        low: 2600,
        decay: 0.035,
        attack: 0.02,
      });
      tape.clack(0.07, 0.8, 1700);
    });
    add("hit", 0.1, 3, (tape) => {
      tape.noise({ gain: 0.8, high: 900, low: 5000, decay: 0.008 });
      tape.thump({ from: 400, to: 180, decay: 0.012, gain: 0.6 });
    });
    add("headshot", 0.4, 2, (tape) => {
      tape.noise({ gain: 1, high: 1200, low: 7000, decay: 0.01 });
      tape.ring(0, [870, 1390, 2230, 3050], 0.055, 0.3);
      tape.thump({ from: 300, to: 120, decay: 0.03, gain: 0.7 });
    });
    add("kill", 0.3, 2, (tape) => {
      tape.thump({ from: 190, to: 55, decay: 0.07, gain: 1.1 });
      tape.noise({ gain: 0.5, high: 200, low: 2000, decay: 0.035 });
    });
    add("hurt", 0.35, 3, (tape) => {
      tape.thump({ from: 130, to: 40, decay: 0.09, gain: 1.3 });
      tape.noise({ gain: 0.8, high: 100, low: 800, decay: 0.06 });
    });
    add("boom", 1.8, 3, (tape) => {
      tape.thump({ from: 110, to: 24, decay: 0.24, gain: 1.6 });
      tape.noise({ gain: 1.3, high: 60, low: 1800, decay: 0.22 });
      tape.noise({ gain: 0.5, high: 400, low: 6000, decay: 0.05 });
      tape.noise({
        at: 0.05,
        gain: 0.3,
        high: 60,
        low: 700,
        decay: 0.45,
        attack: 0.03,
      });
      tape.drive(2.4);
    });
    // Low air horn for the start and end of a round
    add("horn", 0.9, 1, (tape) => {
      for (const [frequency, level] of [
        [196, 0.5],
        [247, 0.35],
        [392, 0.15],
      ]) {
        tape.tone(frequency, level, 0.7);
      }
      tape.drive(1.6);
    });
  }
}

/** A mono buffer that sound layers are mixed onto. */
class Tape {
  readonly data: Float32Array<ArrayBuffer>;

  constructor(
    private readonly rate: number,
    seconds: number,
  ) {
    this.data = new Float32Array(Math.ceil(rate * seconds));
  }

  /** Noise band between `high` and `low` Hz with an exponential decay. */
  noise({ at = 0, gain, high, low, decay, attack = 0.0004 }: NoiseLayer) {
    const smoothLow = 1 - Math.exp((-2 * Math.PI * low) / this.rate);
    const smoothHigh = 1 - Math.exp((-2 * Math.PI * high) / this.rate);
    let first = 0;
    let second = 0;
    let floor = 0;
    this.layer(at, attack + decay * 7, (t) => {
      // Two low-pass stages, then subtract the lows to leave a band.
      first += smoothLow * (Math.random() * 2 - 1 - first);
      second += smoothLow * (first - second);
      floor += smoothHigh * (second - floor);
      return (
        (second - floor) *
        gain *
        1.8 *
        Math.min(1, t / attack) *
        Math.exp(-t / decay)
      );
    });
  }

  /** A sine that drops in pitch: the body of an impact. */
  thump({ at = 0, from, to, decay, gain }: ThumpLayer) {
    let phase = 0;
    this.layer(at, decay * 7, (t) => {
      phase +=
        (2 * Math.PI * (to + (from - to) * Math.exp(-t / (decay * 0.5)))) /
        this.rate;
      return (
        Math.sin(phase) * gain * Math.min(1, t / 0.001) * Math.exp(-t / decay)
      );
    });
  }

  /** Inharmonic partials, as struck metal has. */
  ring(at: number, partials: number[], decay: number, gain: number) {
    for (const partial of partials) {
      const frequency = partial * (0.96 + Math.random() * 0.08);
      this.layer(
        at,
        decay * 6,
        (t) =>
          Math.sin(2 * Math.PI * frequency * t) * gain * Math.exp(-t / decay),
      );
    }
  }

  /** Two metal parts meeting. */
  clack(at: number, gain: number, pitch: number) {
    this.noise({ at, gain, high: pitch * 0.6, low: pitch * 2.4, decay: 0.006 });
    this.ring(at, [pitch, pitch * 1.63], 0.008, gain * 0.25);
    this.thump({
      at,
      from: pitch * 0.2,
      to: pitch * 0.1,
      decay: 0.01,
      gain: gain * 0.35,
    });
  }

  /** A steady, buzzy note with soft ends, for the horn. */
  tone(frequency: number, gain: number, seconds: number) {
    this.layer(0, seconds, (t) => {
      const wave = [1, 2, 3, 4].reduce(
        (sum, n) => sum + Math.sin(2 * Math.PI * frequency * n * t) / n,
        0,
      );
      return wave * gain * 0.5 * Math.min(1, t / 0.04, (seconds - t) / 0.15);
    });
  }

  /** Saturation, which makes loud sounds dense instead of clipped. */
  drive(amount: number) {
    for (let i = 0; i < this.data.length; i++)
      this.data[i] = Math.tanh(this.data[i] * amount);
  }

  /** Caps the peak and fades the last few milliseconds to avoid a click. */
  finish() {
    let peak = 0;
    for (const sample of this.data) peak = Math.max(peak, Math.abs(sample));
    const scale = peak > 0.95 ? 0.95 / peak : 1;
    const fade = Math.floor(this.rate * 0.01);
    for (let i = 0; i < this.data.length; i++) {
      this.data[i] *= scale * Math.min(1, (this.data.length - i) / fade);
    }
    return this.data;
  }

  private layer(at: number, seconds: number, sample: (t: number) => number) {
    const start = Math.floor(at * this.rate);
    const end = Math.min(
      this.data.length,
      start + Math.ceil(seconds * this.rate),
    );
    for (let i = start; i < end; i++)
      this.data[i] += sample((i - start) / this.rate);
  }
}

interface NoiseLayer {
  at?: number;
  gain: number;
  high: number;
  low: number;
  decay: number;
  attack?: number;
}

interface ThumpLayer {
  at?: number;
  from: number;
  to: number;
  decay: number;
  gain: number;
}

/** A short, dull stereo room echo. */
function roomImpulse(context: AudioContext) {
  const length = Math.floor(context.sampleRate * 1.1);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      smooth += 0.35 * (Math.random() * 2 - 1 - smooth);
      data[i] = smooth * Math.exp(-i / (context.sampleRate * 0.22)) * 0.5;
    }
  }
  return impulse;
}
