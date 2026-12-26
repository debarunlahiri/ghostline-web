import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { WeaponId } from "./arsenal";
import { DIFFICULTY, type Difficulty } from "./config";
import { themeFor } from "./themes";
import type { Grips } from "./rig";

export type EnemyGunId =
  | "pistol"
  | "smg"
  | "rifle"
  | "shotgun"
  | "sniper"
  | "lmg"
  | "minigun";
export type ArchetypeId =
  | "grunt"
  | "runner"
  | "trooper"
  | "breacher"
  | "marksman"
  | "heavy"
  | "juggernaut"
  | "elite";

export interface EnemyGun {
  id: EnemyGunId;
  /** Which of the synthesised gunshots to play. */
  sound: WeaponId;
  damage: number;
  pellets: number;
  /** Shots per burst, lowest and highest. */
  burst: [number, number];
  /** Seconds between shots in a burst, and between bursts. */
  interval: number;
  pause: number;
  mag: number;
  reload: number;
  accuracy: number;
  /** Distance it likes to fight from, and beyond which it closes in. */
  range: number;
  reach: number;
  /** Seconds of visible aiming before a shot, so it can be dodged. */
  windup?: number;
}

export const ENEMY_GUNS: Record<EnemyGunId, EnemyGun> = {
  pistol: {
    id: "pistol",
    sound: "pistol",
    damage: 7,
    pellets: 1,
    burst: [1, 2],
    interval: 0.32,
    pause: 0.85,
    mag: 10,
    reload: 1.3,
    accuracy: 1,
    range: 10,
    reach: 28,
  },
  smg: {
    id: "smg",
    sound: "smg",
    damage: 4,
    pellets: 1,
    burst: [4, 7],
    interval: 0.08,
    pause: 0.8,
    mag: 28,
    reload: 1.5,
    accuracy: 0.75,
    range: 7,
    reach: 26,
  },
  rifle: {
    id: "rifle",
    sound: "rifle",
    damage: 7,
    pellets: 1,
    burst: [2, 4],
    interval: 0.13,
    pause: 0.95,
    mag: 24,
    reload: 1.8,
    accuracy: 1,
    range: 15,
    reach: 40,
  },
  shotgun: {
    id: "shotgun",
    sound: "shotgun",
    damage: 4,
    pellets: 6,
    burst: [1, 1],
    interval: 1,
    pause: 0.5,
    mag: 5,
    reload: 2.2,
    accuracy: 1.1,
    range: 4.5,
    reach: 16,
  },
  sniper: {
    id: "sniper",
    sound: "sniper",
    damage: 24,
    pellets: 1,
    burst: [1, 1],
    interval: 1,
    pause: 2.2,
    mag: 4,
    reload: 2.6,
    accuracy: 1.5,
    range: 24,
    reach: 70,
    windup: 1.4,
  },
  minigun: {
    id: "minigun",
    sound: "minigun",
    damage: 5,
    pellets: 1,
    // Long streams with a breather between, the time to get out and shoot back.
    burst: [24, 40],
    interval: 0.06,
    pause: 1.5,
    mag: 200,
    reload: 4.5,
    accuracy: 0.5,
    range: 16,
    reach: 45,
  },
  lmg: {
    id: "lmg",
    sound: "rifle",
    damage: 5,
    pellets: 1,
    burst: [8, 16],
    interval: 0.095,
    pause: 1.3,
    mag: 60,
    reload: 3.4,
    accuracy: 0.65,
    range: 14,
    reach: 40,
  },
};

export interface Archetype {
  id: ArchetypeId;
  name: string;
  gun: EnemyGunId;
  health: number;
  speed: number;
  size: number;
  cloth: number;
  armour: number;
  /** Share of its health that is armour, shown in blue when hit. */
  plate?: number;
  score: number;
  /** First sector it appears in. */
  from: number;
}

export const ARCHETYPES: Record<ArchetypeId, Archetype> = {
  grunt: {
    id: "grunt",
    name: "Grunt",
    gun: "pistol",
    health: 90,
    speed: 1,
    size: 1,
    cloth: 0x9a8f88,
    armour: 0x5e5550,
    score: 100,
    from: 1,
  },
  runner: {
    id: "runner",
    name: "Runner",
    gun: "smg",
    health: 80,
    speed: 1.3,
    size: 0.96,
    cloth: 0x6f8fa0,
    armour: 0x2f6f86,
    score: 130,
    from: 2,
  },
  trooper: {
    id: "trooper",
    name: "Trooper",
    gun: "rifle",
    health: 110,
    speed: 1,
    size: 1,
    cloth: 0x7d8565,
    armour: 0x49522f,
    plate: 0.3,
    score: 150,
    from: 3,
  },
  breacher: {
    id: "breacher",
    name: "Breacher",
    gun: "shotgun",
    health: 150,
    speed: 1.15,
    size: 1.04,
    cloth: 0xa98255,
    armour: 0x8a4a1c,
    plate: 0.35,
    score: 180,
    from: 4,
  },
  marksman: {
    id: "marksman",
    name: "Marksman",
    gun: "sniper",
    health: 80,
    speed: 0.85,
    size: 1,
    cloth: 0x8a7a9c,
    armour: 0x4b3766,
    score: 220,
    from: 5,
  },
  heavy: {
    id: "heavy",
    name: "Heavy",
    gun: "lmg",
    health: 210,
    speed: 0.68,
    size: 1.14,
    cloth: 0x77666a,
    armour: 0x2a2226,
    plate: 0.5,
    score: 320,
    from: 6,
  },
  elite: {
    id: "elite",
    name: "Elite",
    gun: "rifle",
    health: 200,
    speed: 1.3,
    size: 1.02,
    cloth: 0xc8c2bd,
    armour: 0x9a1420,
    plate: 0.4,
    score: 350,
    from: 7,
  },
  juggernaut: {
    id: "juggernaut",
    name: "Juggernaut",
    gun: "minigun",
    health: 5000,
    speed: 0.6,
    size: 1.7,
    cloth: 0x4a4a3a,
    armour: 0x1f2a18,
    plate: 0.75,
    score: 3000,
    // Never in the ordinary mix; it has a sector to itself.
    from: Infinity,
  },
};

export interface SectorRules {
  sector: number;
  /** Kills that clear the sector. */
  quota: number;
  /** Enemies alive at once. */
  count: number;
  reaction: number;
  accuracy: number;
  damage: number;
  health: number;
  speed: number;
  roster: ArchetypeId[];
  headline: string;
}

const HEADLINES = [
  "Light patrol",
  "Fast runners",
  "Riflemen who dodge",
  "Breachers slide in with grenades",
  "Marksmen: watch for lasers",
  "Heavy armour",
  "Elite squad",
];

/** The sector where a juggernaut fights alone. */
export const JUGGERNAUT_SECTOR = 9;
/** And the one where the player wears the suit. */
export const SUIT_SECTOR = 10;

/** How hard a sector is. Everything ramps, then levels off. */
export function sectorRules(
  sector: number,
  difficulty: Difficulty,
): SectorRules {
  const base = DIFFICULTY[difficulty];
  const step = sector - 1;
  // Full steps up to sector 4, then less than half as steep.
  const ramp = Math.min(step, 3) + Math.max(0, step - 3) * 0.4;
  const unlocked = (Object.values(ARCHETYPES) as Archetype[]).filter(
    (type) => type.from <= sector,
  );
  // Newer types are listed more often, so later sectors lean on them.
  const roster = unlocked.flatMap((type) => {
    const fresh = sector - type.from;
    const weight =
      type.id === "grunt"
        ? Math.max(1, 5 - step)
        : type.id === "marksman"
          ? 1
          : type.id === "heavy"
            ? 2
            : fresh === 0
              ? 4
              : 2;
    return Array.from({ length: weight }, () => type.id);
  });
  // Sectors 5 and 6 take one more kill from tougher enemies, to make up for
  // rounds that pierce and a sharper first shot.
  const hardened = sector === 5 || sector === 6;
  const theme = themeFor(sector);
  const twist = theme.enemies;
  const rules: SectorRules = {
    sector,
    quota:
      Math.min(4 + Math.min(step, 3) * 2 + Math.max(0, step - 3), 18) +
      (hardened ? 1 : 0),
    count: Math.min(base.bots + Math.floor(ramp * 0.8), 11),
    reaction: Math.max(0.22, base.reaction * 1.3 * 0.9 ** ramp),
    accuracy: Math.min(0.75, base.accuracy * 0.7 + ramp * 0.04),
    damage: base.damage * Math.min(1.7, 1 + ramp * 0.07),
    health: Math.min(1.9, 1 + ramp * 0.08) * (hardened ? 1.12 : 1),
    speed: base.speed * Math.min(1.45, 0.85 + ramp * 0.06),
    roster,
    headline: HEADLINES[Math.min(step, HEADLINES.length - 1)],
  };
  // The sector's theme bends the numbers.
  rules.count = Math.min(11, rules.count + theme.extra);
  rules.reaction *= twist.reaction ?? 1;
  rules.accuracy *= twist.accuracy ?? 1;
  rules.damage *= twist.damage ?? 1;
  rules.health *= twist.health ?? 1;
  rules.speed *= twist.speed ?? 1;
  if (theme.twist)
    rules.headline = `${theme.name}. ${theme.twist} ${rules.headline}.`;
  if (sector === JUGGERNAUT_SECTOR) {
    rules.quota = rules.count = 1;
    rules.roster = ["juggernaut"];
    // Its health is what it is, whatever the sector's ramp or theme.
    rules.health = 1;
    rules.headline = "JUGGERNAUT. Boss fight. Stay out of reach and wear it down.";
  }
  if (sector === SUIT_SECTOR) {
    // A horde: twice the usual most, on the field and in all.
    rules.quota = 60;
    rules.count = 22;
    rules.headline =
      "You are the juggernaut. Endless minigun, triple grenades, melee to slam.";
  }
  return rules;
}

const metal = new THREE.MeshStandardMaterial({
  color: 0x1b1d23,
  roughness: 0.45,
  metalness: 0.7,
});
const furniture = new THREE.MeshStandardMaterial({
  color: 0x5a3c28,
  roughness: 0.7,
  metalness: 0.1,
});

/** [width, height, length, y, z, wooden] */
type Block = [number, number, number, number, number, boolean?];

const GUN_BLOCKS: Record<EnemyGunId, Block[]> = {
  pistol: [
    [0.045, 0.06, 0.22, 0.02, 0.06],
    [0.04, 0.11, 0.055, -0.05, 0],
  ],
  smg: [
    [0.06, 0.09, 0.32, 0.01, 0.1],
    [0.04, 0.16, 0.05, -0.1, 0.12],
    [0.025, 0.025, 0.12, 0.02, 0.31],
    [0.04, 0.1, 0.05, -0.06, 0],
  ],
  rifle: [
    [0.06, 0.09, 0.42, 0.01, 0.12],
    [0.03, 0.03, 0.26, 0.02, 0.45],
    [0.04, 0.15, 0.07, -0.1, 0.18],
    [0.045, 0.1, 0.2, -0.02, -0.17],
    [0.035, 0.05, 0.1, 0.09, 0.1],
    [0.04, 0.1, 0.05, -0.06, 0],
  ],
  shotgun: [
    [0.06, 0.08, 0.3, 0.01, 0.07],
    [0.04, 0.04, 0.44, 0.03, 0.43],
    [0.06, 0.055, 0.16, -0.03, 0.34, true],
    [0.05, 0.11, 0.24, -0.04, -0.18, true],
  ],
  sniper: [
    [0.055, 0.085, 0.4, 0.01, 0.08],
    [0.026, 0.026, 0.58, 0.025, 0.56],
    [0.05, 0.05, 0.24, 0.1, 0.1],
    [0.05, 0.12, 0.26, -0.03, -0.2, true],
    [0.038, 0.09, 0.06, -0.08, 0.14],
  ],
  lmg: [
    [0.09, 0.12, 0.46, 0, 0.12],
    [0.045, 0.045, 0.34, 0.02, 0.52],
    [0.13, 0.14, 0.12, -0.12, 0.16],
    [0.05, 0.11, 0.2, -0.02, -0.2],
    [0.02, 0.02, 0.18, 0.09, 0.12],
  ],
  // Its round parts are added by addMinigunParts.
  minigun: [[0.15, 0.15, 0.3, -0.01, 0.04]],
};

let barrel: THREE.CylinderGeometry | null = null;
let clamp: THREE.CylinderGeometry | null = null;

let drum: THREE.CylinderGeometry | null = null;
let handle: THREE.TubeGeometry | null = null;

/** Six barrels and their clamps along +z, the arched handle and the drum. */
function addMinigunParts(group: THREE.Group) {
  drum ??= new THREE.CylinderGeometry(0.13, 0.13, 0.13, 22).rotateZ(
    Math.PI / 2,
  );
  handle ??= new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      [
        [0, 0.06, -0.02],
        [0, 0.17, 0],
        [0, 0.19, 0.1],
        [0, 0.17, 0.18],
        [0, 0.06, 0.2],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    ),
    24,
    0.018,
    8,
  );
  const ammunition = new THREE.Mesh(drum, metal);
  ammunition.position.set(0.12, -0.18, 0.02);
  group.add(ammunition, new THREE.Mesh(handle, metal));
  barrel ??= new THREE.CylinderGeometry(0.022, 0.022, 0.55, 10).rotateX(
    Math.PI / 2,
  );
  clamp ??= new THREE.CylinderGeometry(0.092, 0.092, 0.035, 18).rotateX(
    Math.PI / 2,
  );
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const mesh = new THREE.Mesh(barrel, metal);
    mesh.position.set(Math.cos(angle) * 0.06, Math.sin(angle) * 0.06, 0.46);
    group.add(mesh);
  }
  for (const z of [0.22, 0.46, 0.68]) {
    const mesh = new THREE.Mesh(clamp, metal);
    mesh.position.z = z;
    group.add(mesh);
  }
}

const GRIPS: Record<EnemyGunId, [number[], number[], number]> = {
  // right wrist, left wrist, muzzle z
  pistol: [[0, -0.05, -0.03], [0.04, -0.08, -0.02], 0.19],
  smg: [[0, -0.06, -0.04], [0.03, -0.06, 0.17], 0.38],
  rifle: [[0, -0.07, -0.04], [0.03, -0.06, 0.27], 0.59],
  shotgun: [[0, -0.06, -0.08], [0.03, -0.07, 0.27], 0.66],
  sniper: [[0, -0.06, -0.08], [0.03, -0.06, 0.24], 0.86],
  lmg: [[0, -0.08, -0.05], [0.05, -0.09, 0.27], 0.7],
  minigun: [[0, -0.04, -0.13], [0.02, 0.19, 0.1], 0.74],
};

const gunGeometries = new Map<string, THREE.BufferGeometry>();

/** A third-person gun, pointing along +z. */
export function enemyGunModel(id: EnemyGunId): {
  group: THREE.Group;
  grips: Grips;
} {
  const group = new THREE.Group();
  if (id === "minigun") addMinigunParts(group);
  for (const [w, h, d, y, z, wooden] of GUN_BLOCKS[id]) {
    const key = `${w},${h},${d}`;
    let geometry = gunGeometries.get(key);
    if (!geometry) {
      // A long part as wide as it is tall is a barrel or a scope tube.
      geometry =
        w === h && d > w * 2
          ? new THREE.CylinderGeometry(w / 2, w / 2, d, 16).rotateX(
              Math.PI / 2,
            )
          : new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.35);
      gunGeometries.set(key, geometry);
    }
    const mesh = new THREE.Mesh(geometry, wooden ? furniture : metal);
    mesh.position.set(0, y, z);
    group.add(mesh);
  }
  const [right, left, muzzle] = GRIPS[id];
  return {
    group,
    grips: {
      right: new THREE.Vector3().fromArray(right),
      left: new THREE.Vector3().fromArray(left),
      muzzle: new THREE.Vector3(0, 0.02, muzzle),
    },
  };
}
