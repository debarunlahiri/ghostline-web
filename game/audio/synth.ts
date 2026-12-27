/** A mono buffer that sound layers are mixed onto. */
export class Tape {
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

  /** A siren: a tone that climbs and falls every `period` seconds. */
  wail(
    low: number,
    high: number,
    period: number,
    seconds: number,
    gain: number,
  ) {
    let phase = 0;
    this.layer(0, seconds, (t) => {
      const sweep = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / period);
      phase += (2 * Math.PI * (low + (high - low) * sweep)) / this.rate;
      const wave =
        Math.sin(phase) +
        Math.sin(phase * 2) * 0.35 +
        Math.sin(phase * 3) * 0.15;
      return wave * gain * 0.6 * Math.min(1, t / 0.2, (seconds - t) / 0.4);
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

export interface NoiseLayer {
  at?: number;
  gain: number;
  high: number;
  low: number;
  decay: number;
  attack?: number;
}

export interface ThumpLayer {
  at?: number;
  from: number;
  to: number;
  decay: number;
  gain: number;
}

/** A short, dull stereo room echo. */
export function roomImpulse(context: AudioContext) {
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
