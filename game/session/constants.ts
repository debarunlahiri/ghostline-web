import { LOADOUT, WEAPONS, type WeaponId } from "../arsenal";

/** The most pixels drawn per frame, however large the screen. */
export const MAX_PIXELS = 2560 * 1440;
/** Lowest and highest share of the screen's own resolution in auto quality. */
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 1.75;
/** Where auto quality starts, before it has judged any frames. */
export const START_SCALE = 1.5;
/** Time to raise a freshly selected weapon. */
export const DRAW_SECONDS = 0.4;
/** A click this soon before the gun is ready still fires. */
export const TRIGGER_BUFFER = 0.15;
/** Time to bring the gun back up after sprinting. */
export const SPRINT_OUT_SECONDS = 0.12;
/** Extra ammunition each sector brings, as a share of sector 1's. */
const AMMO_PER_SECTOR = 0.1;
/** Rounds in one magazine of yours, which grows with the sector. */
export const magSize = (id: WeaponId, sector: number) =>
  Math.round(WEAPONS[id].mag * (1 + AMMO_PER_SECTOR * (sector - 1)));
export const fullMags = (sector = 1) =>
  Object.fromEntries(LOADOUT.map((id) => [id, magSize(id, sector)])) as Record<
    WeaponId,
    number
  >;
/** Spare magazines carried in free roam. */
export const RESERVE_MAGS = 5;
export const fullReserves = (sector = 1) =>
  Object.fromEntries(
    LOADOUT.map((id) => [
      id,
      magSize(id, sector) * (WEAPONS[id].reserveMags ?? RESERVE_MAGS),
    ]),
  ) as Record<WeaponId, number>;
export const MAX_GRENADES = 4;
export const MAX_SHELLS = 4;
export const MELEE_REACH = 2.4;
/** Your own legs show only when looking at least this far down, in radians. */
export const LEGS_PITCH = -0.55;
/** And only once a vault, jump or roll has been over for this long. */
export const LEGS_SETTLE = 0.3;
/** How far from the player enemies drop in, and the least a cramped map allows. */
export const SPAWN_CLEARANCE = 16;
export const MIN_SPAWN_CLEARANCE = 10;
/** An enemy this far off that has not seen the player for this long is replaced. */
export const LOST_SECONDS = 8;
export const LOST_RANGE = 18;
/** Quiet time at the start of free roam. */
export const OPENING_SECONDS = 2.5;
export const RADIANS_PER_PIXEL = 0.0022;
