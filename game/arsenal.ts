import type { HitZone } from "./config";

export type WeaponId =
  | "rifle"
  | "smg"
  | "shotgun"
  | "sniper"
  | "pistol"
  | "minigun";

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  short: string;
  mag: number;
  /** Seconds between shots. */
  interval: number;
  /** Seconds for a full reload, or for one shell when perShell is set. */
  reload: number;
  perShell?: boolean;
  auto: boolean;
  pellets: number;
  damage: Record<HitZone, number>;
  /** Damage is full up to `start` metres, then fades over `range` down to `floor`. */
  falloff: { start: number; range: number; floor: number };
  muzzleVelocity: number;
  /** Enemies a round can pass through before it stops in the next one. */
  pierce?: number;
  /** Cone half-angles in radians. */
  spread: number;
  /** Extra cone for each pellet of a multi-pellet shot. */
  pelletSpread: number;
  /** Spread multiplier while aiming. */
  adsSpread: number;
  /** Spread added per m/s above a slow walk. */
  moveSpread: number;
  bloom: number;
  maxBloom: number;
  /** Aim kick for the nth shot of a burst: [up, left]. */
  recoil: (shot: number) => [number, number];
  adsFov: number;
  scope?: boolean;
  /** Movement speed multiplier. */
  mobility: number;
  /** Seconds the barrels take to come up to speed before it fires. */
  spinUp?: number;
  /** First sector it can be used in; from the start when unset. */
  sector?: number;
  /** Spare magazines carried in free roam, when not the usual number. */
  reserveMags?: number;
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  rifle: {
    id: "rifle",
    name: "ASSAULT RIFLE",
    short: "Rifle",
    mag: 30,
    interval: 0.1,
    reload: 1.6,
    auto: true,
    pellets: 1,
    damage: { head: 130, body: 34, legs: 25 },
    falloff: { start: 18, range: 70, floor: 0.78 },
    muzzleVelocity: 240,
    pierce: 1,
    spread: 0.0008,
    pelletSpread: 0,
    adsSpread: 0.6,
    moveSpread: 0.009,
    bloom: 0.0042,
    maxBloom: 0.028,
    // Straight up first, then drifting right and back left.
    recoil: (shot) => [
      shot < 8 ? 0.007 + shot * 0.0008 : 0.0022,
      shot < 8 ? 0.0006 : shot < 18 ? -0.0055 : 0.0055,
    ],
    adsFov: 52,
    mobility: 1,
  },
  smg: {
    id: "smg",
    name: "SUBMACHINE GUN",
    short: "SMG",
    mag: 35,
    interval: 0.067,
    reload: 1.4,
    auto: true,
    pellets: 1,
    damage: { head: 105, body: 26, legs: 20 },
    falloff: { start: 10, range: 40, floor: 0.55 },
    muzzleVelocity: 180,
    spread: 0.0035,
    pelletSpread: 0,
    adsSpread: 0.75,
    moveSpread: 0.0025,
    bloom: 0.0026,
    maxBloom: 0.03,
    recoil: (shot) => [
      shot < 10 ? 0.0048 : 0.0018,
      Math.sin(shot * 0.55) * 0.0032,
    ],
    adsFov: 60,
    mobility: 1.08,
  },
  shotgun: {
    id: "shotgun",
    name: "PUMP SHOTGUN",
    short: "Shotgun",
    mag: 6,
    interval: 0.85,
    reload: 0.45,
    perShell: true,
    auto: false,
    pellets: 9,
    damage: { head: 40, body: 17, legs: 12 },
    falloff: { start: 6, range: 24, floor: 0.3 },
    muzzleVelocity: 160,
    spread: 0.002,
    pelletSpread: 0.05,
    adsSpread: 0.75,
    moveSpread: 0.003,
    bloom: 0,
    maxBloom: 0,
    recoil: () => [0.045, 0],
    adsFov: 62,
    mobility: 0.97,
  },
  sniper: {
    id: "sniper",
    name: "BOLT SNIPER",
    short: "Sniper",
    mag: 5,
    interval: 1.3,
    reload: 2.7,
    auto: false,
    pellets: 1,
    damage: { head: 300, body: 120, legs: 75 },
    falloff: { start: 100, range: 100, floor: 1 },
    muzzleVelocity: 220,
    pierce: 2,
    // A no-scope is a gamble that pays close up; scoped it is near perfect.
    spread: 0.025,
    pelletSpread: 0,
    adsSpread: 0.006,
    moveSpread: 0.02,
    bloom: 0,
    maxBloom: 0,
    recoil: () => [0.065, 0],
    adsFov: 22,
    scope: true,
    mobility: 0.88,
  },
  pistol: {
    id: "pistol",
    name: "SIDEARM",
    short: "Pistol",
    mag: 12,
    interval: 0.15,
    reload: 1.15,
    auto: false,
    pellets: 1,
    damage: { head: 105, body: 30, legs: 22 },
    falloff: { start: 12, range: 40, floor: 0.65 },
    muzzleVelocity: 190,
    spread: 0.0018,
    pelletSpread: 0,
    adsSpread: 0.6,
    moveSpread: 0.0035,
    bloom: 0.01,
    maxBloom: 0.035,
    recoil: () => [0.018, 0],
    adsFov: 60,
    mobility: 1.1,
  },
  minigun: {
    id: "minigun",
    name: "MINIGUN",
    short: "Minigun",
    mag: 200,
    interval: 0.03,
    reload: 4.2,
    auto: true,
    pellets: 1,
    damage: { head: 47, body: 12, legs: 9 },
    falloff: { start: 14, range: 50, floor: 0.6 },
    muzzleVelocity: 220,
    spread: 0.011,
    pelletSpread: 0,
    adsSpread: 0.65,
    moveSpread: 0.006,
    bloom: 0.0008,
    maxBloom: 0.018,
    // A steady shove upward that wanders from side to side.
    recoil: (shot) => [
      shot < 12 ? 0.0032 : 0.0012,
      Math.sin(shot * 0.3) * 0.0018,
    ],
    adsFov: 62,
    mobility: 0.72,
    spinUp: 0.6,
    sector: 3,
    reserveMags: 2,
  },
};

/** Order of the number keys. */
export const LOADOUT: WeaponId[] = [
  "rifle",
  "smg",
  "shotgun",
  "sniper",
  "pistol",
  "minigun",
];

/** The weapons available in a sector. */
export const loadoutFor = (sector: number) =>
  LOADOUT.filter((id) => (WEAPONS[id].sector ?? 1) <= sector);

/** Share of its damage a round keeps after each enemy it passes through. */
export const PIERCE_KEPT = 0.65;

export function damageAt(spec: WeaponSpec, zone: HitZone, distance: number) {
  const { start, range, floor } = spec.falloff;
  return (
    spec.damage[zone] *
    Math.min(1, Math.max(floor, 1 - (distance - start) / range))
  );
}
