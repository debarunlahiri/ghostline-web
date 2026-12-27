import { Tape } from "./synth";

/** Renders every sound, with a few takes of those that repeat quickly. */
export function buildBank(
  bank: Map<string, AudioBuffer[]>,
  context: AudioContext,
  rate: number,
) {
  const add = (
    name: string,
    seconds: number,
    takes: number,
    design: (tape: Tape) => void,
  ) => {
    const buffers = Array.from({ length: takes }, () => {
      const tape = new Tape(rate, seconds);
      design(tape);
      const buffer = context.createBuffer(1, tape.data.length, rate);
      buffer.copyToChannel(tape.finish(), 0);
      return buffer;
    });
    bank.set(name, buffers);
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

  // No single crack stands out: at this rate the shots run into one roar, with
  // the whine of the motor under it.
  add("minigun", 0.3, 4, (tape) => {
    tape.noise({ gain: 1.1, high: 120, low: 2200, decay: 0.045 });
    tape.noise({ gain: 0.5, high: 1800, low: 7000, decay: 0.006 });
    tape.thump({ from: 130, to: 45, decay: 0.05, gain: 1.3 });
    tape.tone(96, 0.45, 0.2);
    tape.drive(3);
  });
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
  // A rifle through a suppressor: a dull cough and the action.
  add("suppressed", 0.7, 3, (tape) => {
    tape.thump({ from: 140, to: 45, decay: 0.05, gain: 0.9 });
    tape.noise({ gain: 0.9, high: 250, low: 2200, decay: 0.045 });
    tape.noise({
      at: 0.02,
      gain: 0.25,
      high: 700,
      low: 4000,
      decay: 0.12,
      attack: 0.02,
    });
    tape.clack(0.04, 0.12, 2300);
    tape.drive(1.4);
  });
  add("crack", 0.25, 3, (tape) => {
    tape.noise({ gain: 1.4, high: 2500, low: 12000, decay: 0.006 });
    tape.noise({ at: 0.012, gain: 0.4, high: 500, low: 3000, decay: 0.03 });
  });
  // A bullet arriving, heard from far off: a wet slap, a smack or a clang.
  add("flesh", 0.3, 3, (tape) => {
    tape.thump({ from: 160, to: 55, decay: 0.045, gain: 1.2 });
    tape.noise({ gain: 0.8, high: 150, low: 1300, decay: 0.03 });
  });
  add("masonry", 0.5, 3, (tape) => {
    tape.noise({ gain: 1, high: 500, low: 4500, decay: 0.02 });
    tape.noise({ at: 0.02, gain: 0.3, high: 800, low: 3500, decay: 0.09 });
    tape.thump({ from: 220, to: 90, decay: 0.025, gain: 0.5 });
  });
  add("plate", 0.7, 3, (tape) => {
    tape.noise({ gain: 0.7, high: 1500, low: 8000, decay: 0.008 });
    tape.ring(0, [620, 1470, 2380], 0.09, 0.35);
  });
  add("heart", 0.45, 1, (tape) => {
    tape.thump({ from: 75, to: 38, decay: 0.045, gain: 1.2 });
    tape.thump({ at: 0.17, from: 68, to: 34, decay: 0.04, gain: 0.8 });
  });
  add("inhale", 0.8, 2, (tape) => {
    tape.noise({ gain: 0.45, high: 500, low: 2200, decay: 0.14, attack: 0.3 });
  });
  add("exhale", 0.9, 2, (tape) => {
    tape.noise({ gain: 0.45, high: 250, low: 1400, decay: 0.2, attack: 0.08 });
  });
  add("siren", 6, 1, (tape) => {
    tape.wail(320, 780, 3, 6, 0.55);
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
