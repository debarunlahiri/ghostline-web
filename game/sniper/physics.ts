/**
 * External ballistics as a modified point mass: translation is integrated in
 * full, and the effects of spin are added from empirical formulas. Plain
 * numbers only, so it can be run and checked without a browser.
 *
 * Units are SI: metres, seconds, kilograms, kelvin, pascals.
 */

export const GRAVITY = 9.80665;
/** Specific gas constants for dry air and water vapour, J/(kg·K). */
const R_AIR = 287.05;
const R_VAPOUR = 461.5;
const GAMMA = 1.4;
/** The Earth's spin, radians a second. */
const OMEGA = 7.2921e-5;

export interface Vec {
  x: number;
  y: number;
  z: number;
}

// ---- Atmosphere ----

export interface Weather {
  celsius: number;
  /** Metres above the sea. */
  altitude: number;
  /** 0 to 1. */
  humidity: number;
  /** Degrees north; south is negative. */
  latitude: number;
  /** Compass bearing of the map's far end (world -z), radians. */
  bearing: number;
}

export interface Air extends Weather {
  pressure: number;
  density: number;
  speedOfSound: number;
}

export function atmosphere(weather: Weather): Air {
  const { celsius, altitude, humidity } = weather;
  const kelvin = celsius + 273.15;
  const pressure = 101325 * (1 - 2.25577e-5 * altitude) ** 5.25588;
  // Magnus-Tetens saturation pressure of water.
  const vapour =
    humidity * 610.94 * Math.exp((17.625 * celsius) / (celsius + 243.04));
  // ρ = P/RT, for the dry air and the vapour each.
  const density =
    (pressure - vapour) / (R_AIR * kelvin) + vapour / (R_VAPOUR * kelvin);
  // c = √(γP/ρ), which is √(γRT) for dry air.
  const speedOfSound = Math.sqrt((GAMMA * pressure) / density);
  return { ...weather, pressure, density, speedOfSound };
}

export const STANDARD = atmosphere({
  celsius: 15,
  altitude: 0,
  humidity: 0.5,
  latitude: 34,
  bearing: 0,
});

// ---- Drag ----

/** The G7 standard projectile's drag coefficient against Mach number. */
const G7: [number, number][] = [
  [0, 0.12],
  [0.5, 0.119],
  [0.7, 0.12],
  [0.8, 0.124],
  [0.9, 0.146],
  [0.95, 0.205],
  [1, 0.38],
  [1.05, 0.404],
  [1.1, 0.401],
  [1.2, 0.388],
  [1.4, 0.358],
  [1.6, 0.332],
  [1.8, 0.312],
  [2, 0.298],
  [2.5, 0.27],
  [3, 0.242],
];

export function dragCoefficient(mach: number) {
  const next = G7.findIndex(([m]) => m >= mach);
  if (next < 0) return G7[G7.length - 1][1];
  if (next === 0) return G7[0][1];
  const [m0, c0] = G7[next - 1];
  const [m1, c1] = G7[next];
  return c0 + ((c1 - c0) * (mach - m0)) / (m1 - m0);
}

// ---- Internal ballistics ----

export interface Cartridge {
  /** Bullet mass, kg. */
  mass: number;
  /** Bullet diameter and length, m. */
  calibre: number;
  length: number;
  /** Powder mass, kg. */
  powder: number;
  /** G7 ballistic coefficient, lb/in². */
  bc: number;
  /** Muzzle velocity from the reference barrel at 15 °C. */
  velocity: number;
  /** Barrel length for one turn of the rifling, m. */
  twist: number;
}

export const REFERENCE_BARREL = 0.61;

/**
 * Work done by gas expanding adiabatically behind the bullet, as a share of
 * what it could do in an endless barrel. `chamber` is the length of bore with
 * the same volume as the case.
 */
const expansion = (barrel: number, chamber = 0.08) =>
  1 - (chamber / (chamber + barrel)) ** 0.25;

/** ½mv² is that work, so speed goes as its square root. */
export function muzzleVelocity(
  cartridge: Cartridge,
  barrel: number,
  celsius: number,
) {
  const length = Math.sqrt(expansion(barrel) / expansion(REFERENCE_BARREL));
  // Warm powder burns faster: about 0.6 m/s a degree.
  return cartridge.velocity * length + (celsius - 15) * 0.6;
}

// ---- Spin ----

/** Miller's gyroscopic stability factor. Above 1 the bullet flies point first. */
export function stability(cartridge: Cartridge, velocity: number, air: Air) {
  const inches = cartridge.calibre / 0.0254;
  const grains = cartridge.mass * 15432.36;
  const turns = cartridge.twist / cartridge.calibre;
  const length = cartridge.length / cartridge.calibre;
  const still =
    (30 * grains) / (turns ** 2 * inches ** 3 * length * (1 + length ** 2));
  const speed = Math.cbrt((velocity * 3.28084) / 2800);
  const thin = ((air.celsius + 273.15) / 288.15) * (101325 / air.pressure);
  return still * speed * thin;
}

/** Spin in radians a second; it dies away far more slowly than speed does. */
export const spinRate = (
  cartridge: Cartridge,
  velocity: number,
  seconds: number,
) => ((2 * Math.PI * velocity) / cartridge.twist) * Math.exp(-seconds / 25);

/** ½Iω², with I for a pointed cylinder. */
export function rotationalEnergy(cartridge: Cartridge, omega: number) {
  const inertia = 0.45 * cartridge.mass * (cartridge.calibre / 2) ** 2;
  return 0.5 * inertia * omega ** 2;
}

export const reynolds = (cartridge: Cartridge, velocity: number, air: Air) =>
  (air.density * velocity * cartridge.length) / 1.81e-5;

/** Litz's gyroscopic drift to the right for a right hand twist, metres. */
const spinDrift = (factor: number, seconds: number) =>
  0.0254 * 1.25 * (factor + 1.2) * seconds ** 1.83;

// ---- Flight ----

export interface Load {
  cartridge: Cartridge;
  velocity: number;
  stability: number;
}

export interface Projectile {
  load: Load;
  position: Vec;
  velocity: Vec;
  age: number;
  /** Level direction to the right of the line it was fired on. */
  right: Vec;
  drifted: number;
}

/**
 * Sends a bullet on its way. A crosswind also nudges a spinning bullet up or
 * down as it leaves the muzzle (aerodynamic jump).
 */
export function launch(
  load: Load,
  origin: Vec,
  direction: Vec,
  wind: Vec,
): Projectile {
  const flat = Math.hypot(direction.x, direction.z) || 1;
  const right = { x: -direction.z / flat, y: 0, z: direction.x / flat };
  const cross = wind.x * right.x + wind.z * right.z;
  const length = load.cartridge.length / load.cartridge.calibre;
  // Minutes of angle for each mile an hour across, by Litz's estimate.
  const moa = 0.01 * load.stability - 0.0024 * length + 0.032;
  // Wind from the right lifts a right hand twist bullet.
  const jump = -cross * 2.23694 * moa * (Math.PI / 10800);
  return {
    load,
    position: { ...origin },
    velocity: {
      x: direction.x * load.velocity,
      y: (direction.y + jump) * load.velocity,
      z: direction.z * load.velocity,
    },
    age: 0,
    right,
    drifted: 0,
  };
}

/** F = ma: drag against the moving air, gravity and the Coriolis force. */
function acceleration(load: Load, v: Vec, wind: Vec, air: Air): Vec {
  // Speed relative to the air is what drag feels.
  const x = v.x - wind.x;
  const y = v.y - wind.y;
  const z = v.z - wind.z;
  const speed = Math.hypot(x, y, z);
  const { mass, calibre, bc } = load.cartridge;
  // Form factor: this bullet's drag against the G7 standard's.
  const form = mass / 0.45359237 / (calibre / 0.0254) ** 2 / bc;
  const mach = speed / air.speedOfSound;
  // Near the speed of sound a marginally stable bullet yaws and drags more.
  const yaw = mach > 0.9 && mach < 1.2 ? 1 + 0.12 / load.stability : 1;
  const area = (Math.PI * calibre ** 2) / 4;
  // Fd = ½ρCdAv², then a = Fd/m.
  const k =
    (0.5 * air.density * dragCoefficient(mach) * form * yaw * area * speed) /
    mass;

  // The Earth's spin in map axes; a = -2Ω × v.
  const latitude = (air.latitude * Math.PI) / 180;
  const wx = -OMEGA * Math.cos(latitude) * Math.sin(air.bearing);
  const wy = OMEGA * Math.sin(latitude);
  const wz = -OMEGA * Math.cos(latitude) * Math.cos(air.bearing);

  return {
    x: -k * x - 2 * (wy * v.z - wz * v.y),
    y: -k * y - 2 * (wz * v.x - wx * v.z) - GRAVITY,
    z: -k * z - 2 * (wx * v.y - wy * v.x),
  };
}

const along = (a: Vec, b: Vec, s: number) => ({
  x: a.x + b.x * s,
  y: a.y + b.y * s,
  z: a.z + b.z * s,
});

/** One fourth order Runge-Kutta step. */
export function advance(bullet: Projectile, wind: Vec, air: Air, dt: number) {
  const { load, position, velocity: v } = bullet;
  const a1 = acceleration(load, v, wind, air);
  const v2 = along(v, a1, dt / 2);
  const a2 = acceleration(load, v2, wind, air);
  const v3 = along(v, a2, dt / 2);
  const a3 = acceleration(load, v3, wind, air);
  const v4 = along(v, a3, dt);
  const a4 = acceleration(load, v4, wind, air);
  for (const axis of ["x", "y", "z"] as const) {
    position[axis] +=
      (dt / 6) * (v[axis] + 2 * v2[axis] + 2 * v3[axis] + v4[axis]);
    v[axis] += (dt / 6) * (a1[axis] + 2 * a2[axis] + 2 * a3[axis] + a4[axis]);
  }
  bullet.age += dt;
  const drift = spinDrift(load.stability, bullet.age);
  position.x += bullet.right.x * (drift - bullet.drifted);
  position.z += bullet.right.z * (drift - bullet.drifted);
  bullet.drifted = drift;
}

/**
 * Where a shot aimed along `yaw`, `elevation` above level, is once it has
 * covered `range`: fall below the line of departure's level, drift to the
 * right, time taken and speed left.
 */
export function solve(
  load: Load,
  air: Air,
  range: number,
  wind: Vec,
  yaw = 0,
  elevation = 0,
) {
  const ahead = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  const direction = {
    x: ahead.x * Math.cos(elevation),
    y: Math.sin(elevation),
    z: ahead.z * Math.cos(elevation),
  };
  const bullet = launch(load, { x: 0, y: 0, z: 0 }, direction, wind);
  const { position: p, velocity: v } = bullet;
  while (p.x * ahead.x + p.z * ahead.z < range && bullet.age < 5)
    advance(bullet, wind, air, 1 / 200);
  return {
    drop: -p.y,
    drift: p.x * bullet.right.x + p.z * bullet.right.z,
    time: bullet.age,
    speed: Math.hypot(v.x, v.y, v.z),
  };
}

/** The upward angle that puts the bullet on the sight line at `range`. */
export function zeroAngle(load: Load, air: Air, range: number) {
  let angle = 0;
  for (let i = 0; i < 4; i++)
    angle += Math.atan2(
      solve(load, air, range, { x: 0, y: 0, z: 0 }, 0, angle).drop,
      range,
    );
  return angle;
}

// ---- Terminal ballistics ----

export type Substance =
  "earth" | "concrete" | "brick" | "sand" | "wood" | "steel";

/**
 * How hard each resists: the stress, in pascals, a bullet must overcome to push
 * through. Force is stress times frontal area, and work is force times depth.
 */
const RESISTANCE: Record<Substance, number> = {
  earth: 4.5e8,
  concrete: 1e9,
  brick: 5.2e8,
  sand: 4.2e8,
  wood: 9e7,
  steel: 2e9,
};

/**
 * Joules lost going `depth` metres through. Steel here is the thin skin of a
 * hollow container or truck, met twice.
 */
export function penetrationCost(
  cartridge: Cartridge,
  substance: Substance,
  depth: number,
) {
  const area = (Math.PI * cartridge.calibre ** 2) / 4;
  return RESISTANCE[substance] * area * (substance === "steel" ? 0.006 : depth);
}

export const kineticEnergy = (mass: number, speed: number) =>
  0.5 * mass * speed ** 2;

/** Momentum of the bullet and powder gas, which the rifle takes backwards. */
export const recoilImpulse = (cartridge: Cartridge, velocity: number) =>
  cartridge.mass * velocity + cartridge.powder * 1200;
