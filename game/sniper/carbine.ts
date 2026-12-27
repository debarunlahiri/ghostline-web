/**
 * The assault rifle carried beside the sniper rifle: the same external
 * ballistics, plus what rapid fire adds. Plain numbers, no three.js.
 */
import type { Cartridge } from "./physics";

/** 5.56 × 45 mm, 62 grain. */
export const CARBINE_ROUND: Cartridge = {
  mass: 0.004,
  calibre: 0.0057,
  length: 0.023,
  powder: 0.0016,
  bc: 0.151,
  velocity: 960,
  twist: 0.178,
};

export const CARBINE = {
  name: "5.56 NATO · red dot",
  /** A 14.5 inch barrel, m. */
  barrel: 0.368,
  magazine: 30,
  reserve: 150,
  /** Seconds between rounds: 800 a minute. */
  interval: 0.075,
  reload: 2.2,
  /** Metres at which the unsuppressed report is heard. */
  noise: 220,
};

const MASS = 3.5;
const LENGTH = 0.84;
/** Shoulder to centre of mass, and the bore's height above the shoulder. */
const PIVOT = 0.3;
const LEVER = 0.06;
const BARREL_MASS = 0.9;
/** Specific heat of steel, J/(kg·K), and its linear expansion per kelvin. */
const STEEL_HEAT = 470;
const EXPANSION = 12e-6;
/** Seconds for the barrel to lose most of its excess heat to the air. */
const COOLING = 60;

/** The barrel as a cantilever: k = 3EI/L³, f = √(k/m) / 2π. */
const BORE = CARBINE_ROUND.calibre;
const STIFFNESS =
  (3 * 200e9 * ((Math.PI * (0.018 ** 4 - BORE ** 4)) / 64)) /
  CARBINE.barrel ** 3;
const WHIP_HZ = Math.sqrt(STIFFNESS / (0.25 * BARREL_MASS)) / (2 * Math.PI);

/** A normally distributed value with a mean of 0 and a deviation of 1. */
const gaussian = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) *
  Math.cos(2 * Math.PI * Math.random());

export class Carbine {
  mag = CARBINE.magazine;
  reserve = CARBINE.reserve;
  cooldown = 0;
  reloadTime = 0;
  /** Kelvin the barrel is above the air. */
  heat = 0;
  /** Rounds in the present burst. */
  private burst = 0;
  private sinceShot = 10;
  /** Recent departures from the point of aim, radians. */
  private group: [number, number][] = [];

  /** How much the hot barrel has grown, m. */
  constructor(private readonly muzzle: { recoil: number; heat: number }) {}

  get expansion() {
    return EXPANSION * CARBINE.barrel * this.heat;
  }

  /** Standard deviation of the recent shots about their middle, radians. */
  get spread() {
    const n = this.group.length;
    if (n < 2) return null;
    const mean = [0, 1].map(
      (axis) => this.group.reduce((sum, shot) => sum + shot[axis], 0) / n,
    );
    return Math.sqrt(
      this.group.reduce(
        (sum, [x, y]) => sum + (x - mean[0]) ** 2 + (y - mean[1]) ** 2,
        0,
      ) / n,
    );
  }

  cool(dt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.heat *= Math.exp(-dt / COOLING);
    this.sinceShot += dt;
    if (this.sinceShot > 0.25) this.burst = 0;
  }

  /**
   * Fires one round. Returns how far it leaves off the sights, in radians:
   * `unsteady` is the shooter's own scatter, over that of the rifle.
   */
  discharge(muzzleEnergy: number, unsteady: number) {
    // Mechanical scatter grows as the barrel heats.
    const sigma = 0.00035 * (1 + this.heat / 150) + unsteady;
    // The barrel is still ringing from the last round.
    const whip =
      0.00025 *
      Math.exp(-this.sinceShot / 0.1) *
      Math.sin(2 * Math.PI * WHIP_HZ * this.sinceShot);
    const yaw = gaussian() * sigma;
    // A hot barrel walks the point of impact upward.
    const pitch = gaussian() * sigma + whip + this.heat * 0.000004;
    this.group.push([yaw, pitch]);
    if (this.group.length > 20) this.group.shift();
    // Q = mcΔT, taking about as much heat into the steel as leaves the muzzle.
    // A suppressor holds the hot gas against the muzzle.
    this.heat +=
      (muzzleEnergy * 0.9 * this.muzzle.heat) / (BARREL_MASS * STEEL_HEAT);
    this.cooldown = CARBINE.interval;
    this.sinceShot = 0;
    this.burst += 1;
    return { yaw, pitch };
  }

  /**
   * Muzzle rise from a momentum `impulse` acting above the shoulder:
   * ω = J·h / I. `climb` is what stays and must be pulled down by hand.
   */
  recoil(impulse: number, braced: number) {
    const inertia = (MASS * LENGTH ** 2) / 12 + MASS * PIVOT ** 2;
    const rise = (impulse * LEVER * this.muzzle.recoil) / inertia;
    const tiring = Math.min(1, 0.4 + this.burst / 10);
    return {
      /** For the spring the sights ride on. */
      kick: (rise / 17) * 0.3 * braced,
      climb: 0.004 * this.muzzle.recoil * braced * tiring,
      drift:
        (Math.random() - 0.4) * 0.003 * this.muzzle.recoil * braced * tiring,
    };
  }
}
