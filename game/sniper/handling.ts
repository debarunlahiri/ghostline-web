/**
 * How the rifle sits in the shooter's hands. Everything here is an angle off
 * where the mouse points, in radians, or a fraction.
 */

/** Smooth random wandering between -1 and 1, different for each seed. */
function noise(t: number, seed: number) {
  const hash = (n: number) => {
    const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
  };
  const i = Math.floor(t);
  const f = t - i;
  const s = f * f * (3 - 2 * f);
  return hash(i) * (1 - s) + hash(i + 1) * s;
}

/** A damped spring, for anything with mass that is knocked and settles. */
class Spring {
  value = 0;
  velocity = 0;

  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}

  update(dt: number) {
    // Small steps keep it stable on a slow frame.
    for (let left = dt; left > 0; left -= 1 / 240) {
      const step = Math.min(left, 1 / 240);
      this.velocity +=
        (-this.stiffness * this.value - this.damping * this.velocity) * step;
      this.value += this.velocity * step;
    }
    return this.value;
  }
}

/** Seconds of one breath: in, out, then the natural pause before the next. */
const IN = 1.4;
const OUT = 1.6;
const PAUSE = 1.5;

export interface Body {
  /** Milliradians of wobble the stance and attachments allow. */
  steadiness: number;
  heart: number;
  /** Seconds since the last heartbeat, as a share of one. */
  beat: number;
  speed: number;
  holding: boolean;
  held: number;
  winded: boolean;
}

export class Handling {
  pitch = 0;
  yaw = 0;
  /** How far the shooter's eye sits off the middle of the scope, -1 to 1. */
  eyeX = 0;
  eyeY = 0;

  private time = Math.random() * 100;
  private breathAt = 0;
  /** Lets the breathing fade and return rather than jump. */
  private depth = 1;
  private readonly kickPitch = new Spring(120, 15);
  private readonly kickYaw = new Spring(140, 16);
  /** The muzzle trails the eye when the rifle is swung, then catches up. */
  private readonly lagPitch = new Spring(95, 17);
  private readonly lagYaw = new Spring(95, 17);
  private lastPitch = 0;
  private lastYaw = 0;

  /** Where the chest is in its cycle, 0 empty to 1 full. */
  get lungs() {
    const t = this.breathAt;
    if (t < IN) return 0.5 - 0.5 * Math.cos((t / IN) * Math.PI);
    if (t < IN + OUT) return 0.5 + 0.5 * Math.cos(((t - IN) / OUT) * Math.PI);
    return 0;
  }

  /** A shot: the muzzle jumps up and a little to one side. */
  recoil(strength: number) {
    this.kickPitch.velocity += strength * 17;
    this.kickYaw.velocity += (Math.random() - 0.35) * strength * 8;
  }

  /** A nudge, such as the bolt being worked. */
  bump(strength: number) {
    this.kickPitch.velocity -= strength;
    this.kickYaw.velocity += strength * 0.6;
  }

  update(
    dt: number,
    lookPitch: number,
    lookYaw: number,
    scoped: boolean,
    body: Body,
  ) {
    this.time += dt;
    // Holding your breath stops the chest wherever it happens to be, and air
    // is let out again from there.
    if (!body.holding)
      this.breathAt =
        (this.breathAt + dt * (body.winded ? 2.4 : 0.7 + body.heart / 220)) %
        (IN + OUT + PAUSE);
    this.depth += ((body.winded ? 2.2 : 1) - this.depth) * Math.min(1, dt * 3);

    const turned = (now: number, before: number) =>
      Math.atan2(Math.sin(now - before), Math.cos(now - before));
    const clamp = (value: number) => Math.max(-0.025, Math.min(0.025, value));
    this.lagPitch.value = clamp(
      this.lagPitch.value - turned(lookPitch, this.lastPitch) * 0.3,
    );
    this.lagYaw.value = clamp(
      this.lagYaw.value - turned(lookYaw, this.lastYaw) * 0.3,
    );
    this.lastPitch = lookPitch;
    this.lastYaw = lookYaw;

    const size = body.steadiness;
    // Held too long, the muscles begin to shake.
    const strain = Math.max(0, body.held - 3.5);
    const drift = (body.holding ? 0.18 + strain * 0.3 : 1) * size;
    const tremor = (body.holding ? 0.35 + strain : 1) * size * 0.11;
    const t = this.time;
    // A slow aimless wander with a fine tremble on top: it never repeats.
    let x = noise(t * 0.55, 1) * drift * 0.9 + noise(t * 8, 2) * tremor;
    let y = noise(t * 0.5, 3) * drift * 0.7 + noise(t * 9, 4) * tremor;
    // The chest lifts the rifle as it fills.
    y += (this.lungs - 0.3) * size * 2.2 * this.depth;
    x += (this.lungs - 0.3) * size * 0.45 * this.depth;
    // Each heartbeat is a small sharp tick.
    y += Math.exp(-body.beat * 11) * size * 0.3 * (body.heart / 80);
    x += noise(t * 3, 5) * body.speed * 4;
    y += noise(t * 3.4, 6) * body.speed * 4;
    const hip = scoped ? 1 : 0.35;

    const kickPitch = this.kickPitch.update(dt);
    const kickYaw = this.kickYaw.update(dt);
    const lagPitch = this.lagPitch.update(dt);
    const lagYaw = this.lagYaw.update(dt);
    this.pitch = (y * hip) / 1000 + kickPitch + lagPitch;
    this.yaw = (x * hip) / 1000 + kickYaw + lagYaw;

    const limit = (value: number) => Math.max(-1, Math.min(1, value));
    this.eyeX = limit(
      lagYaw * 45 + kickYaw * 25 + noise(t * 0.7, 7) * 0.05 * size,
    );
    this.eyeY = limit(
      lagPitch * 45 + kickPitch * 70 + noise(t * 0.6, 8) * 0.05 * size,
    );
  }
}
