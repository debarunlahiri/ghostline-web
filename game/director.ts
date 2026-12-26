import { FINALE_SECONDS, INTRO_SECONDS } from "./audio/finale";
import * as THREE from "three";
import {
  sectorRules,
  SUIT_SECTOR,
  type ArchetypeId,
  type SectorRules,
  enemyGunModel,
  type EnemyGunId,
} from "./enemies";
import type { Difficulty } from "./config";

/** Breather between clearing a sector and the next one starting. */
export const BREAK_SECONDS = 8;
export const COMBO_SECONDS = 4.5;
const MAX_COMBO = 5;

/** Tracks the kill sections and the combo multiplier. */
export class Director {
  rules: SectorRules;
  sectorKills = 0;
  /** Seconds left of the breather; 0 while fighting. */
  breather = 0;
  /** Set once the show after the last sector is over. */
  won = false;
  combo = 1;
  private comboTime = 0;

  constructor(
    private difficulty: Difficulty,
    sector = 1,
  ) {
    this.rules = sectorRules(sector, difficulty);
  }

  /** Dev tools: counts the sector's quota as met and starts the breather. */
  clear() {
    if (this.breather > 0) return;
    this.sectorKills = this.rules.quota;
    this.startBreather();
  }

  private startBreather() {
    this.breather =
      this.rules.sector === SUIT_SECTOR
        ? INTRO_SECONDS + FINALE_SECONDS
        : BREAK_SECONDS;
  }

  /** Counts a kill and returns its score. */
  kill(base: number, bonus: number) {
    if (this.comboTime > 0) this.combo = Math.min(MAX_COMBO, this.combo + 1);
    this.comboTime = COMBO_SECONDS;
    const score = (base + bonus) * this.combo;
    if (this.breather === 0) {
      this.sectorKills += 1;
      if (this.sectorKills >= this.rules.quota) this.startBreather();
    }
    return score;
  }

  /** Returns true on the frame a harder sector begins. */
  update(dt: number) {
    this.comboTime = Math.max(0, this.comboTime - dt);
    if (this.comboTime === 0) this.combo = 1;
    if (this.breather === 0) return false;
    this.breather = Math.max(0, this.breather - dt);
    if (this.breather > 0) return false;
    // There is nothing after the last sector: the round is won.
    if (this.rules.sector >= SUIT_SECTOR) {
      this.won = true;
      return false;
    }
    this.rules = sectorRules(this.rules.sector + 1, this.difficulty);
    this.sectorKills = 0;
    return true;
  }

  pick(alive: ArchetypeId[]): ArchetypeId {
    const { roster } = this.rules;
    const choice = roster[Math.floor(Math.random() * roster.length)];
    // One sniper or heavy at a time while they are new, two from sector 7.
    const capped = choice === "marksman" || choice === "heavy";
    const limit = this.rules.sector < 7 ? 1 : 2;
    return capped && alive.filter((type) => type === choice).length >= limit
      ? "grunt"
      : choice;
  }
}

export interface PickupKind {
  kind: "health" | "armour" | "ammo" | "grenade";
}

/** What was left in a dead enemy's gun. */
export interface GunAmmo {
  gun: EnemyGunId;
  rounds: number;
}

interface Pickup extends PickupKind {
  /** Set for a dropped gun, which gives only its own ammo. */
  load?: GunAmmo;
  mesh: THREE.Group;
  age: number;
  /** Set while the player stands on it, so a refusal is reported once. */
  touching: boolean;
}

const COLOURS = {
  health: 0x4dff88,
  armour: 0x4db8ff,
  ammo: 0xffc233,
  grenade: 0xff5a3a,
};
/** Seconds a drop lies before it goes. Ammo waits longer: the fight comes first. */
const LIFETIME = 25;
const AMMO_LIFETIME = 60;

interface Shape {
  body: THREE.BufferGeometry[];
  /** Drawn dark over the body, so the shape reads at a glance. */
  detail: THREE.BufferGeometry[];
}

/** The armour insert of the HUD icon: clipped top corners and two ridges. */
function plateShape(): Shape {
  const outline = new THREE.Shape(
    [
      [-0.09, 0.2],
      [0.09, 0.2],
      [0.16, 0.09],
      [0.16, -0.18],
      [0.13, -0.2],
      [-0.13, -0.2],
      [-0.16, -0.18],
      [-0.16, 0.09],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const slab = new THREE.ExtrudeGeometry(outline, {
    depth: 0.05,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 3,
  }).translate(0, 0, -0.025);
  const ridges = [0.06, -0.08].map((y) =>
    new THREE.BoxGeometry(0.22, 0.022, 0.082).translate(0, y, 0),
  );
  return { body: [slab], detail: ridges };
}

/** A frag grenade: ribbed body, fuse, lever and pull ring. */
function grenadeShape(): Shape {
  const body = new THREE.SphereGeometry(0.13, 24, 18)
    .scale(1, 1.18, 1)
    .translate(0, -0.04, 0);
  const neck = new THREE.CylinderGeometry(0.05, 0.06, 0.07, 16).translate(
    0,
    0.13,
    0,
  );
  const lever = new THREE.BoxGeometry(0.035, 0.2, 0.05)
    .rotateZ(0.5)
    .translate(0.11, 0.09, 0);
  const pull = new THREE.TorusGeometry(0.045, 0.01, 8, 24).translate(
    -0.09,
    0.16,
    0,
  );
  const ribs = [-0.11, -0.04, 0.03].map((y) => {
    const radius = 0.131 * Math.sqrt(1 - ((y + 0.04) / 0.153) ** 2);
    return new THREE.TorusGeometry(radius, 0.008, 6, 32)
      .rotateX(Math.PI / 2)
      .translate(0, y, 0);
  });
  const seam = new THREE.TorusGeometry(0.131, 0.008, 6, 32)
    .scale(1, 1.18, 1)
    .translate(0, -0.04, 0);
  return { body: [body, neck, lever, pull], detail: [...ribs, seam] };
}

/** Supplies that enemies drop. Walk over them to collect. */
export class Pickups {
  private items: Pickup[] = [];
  private readonly geometry = new THREE.BoxGeometry(0.26, 0.26, 0.26);
  private readonly ring = new THREE.TorusGeometry(0.3, 0.015, 6, 24);
  /** Armour and grenades lie as themselves, to tell them from supply boxes. */
  private readonly plate = plateShape();
  private readonly grenade = grenadeShape();
  private readonly dark = new THREE.MeshBasicMaterial({ color: 0x141a22 });
  private readonly materials = {
    health: new THREE.MeshBasicMaterial({
      color: COLOURS.health,
      toneMapped: false,
    }),
    armour: new THREE.MeshBasicMaterial({
      color: COLOURS.armour,
      toneMapped: false,
    }),
    ammo: new THREE.MeshBasicMaterial({
      color: COLOURS.ammo,
      toneMapped: false,
    }),
    grenade: new THREE.MeshBasicMaterial({
      color: COLOURS.grenade,
      toneMapped: false,
    }),
  };

  constructor(private readonly scene: THREE.Scene) {}

  drop(point: THREE.Vector3, kind: PickupKind["kind"], load?: GunAmmo) {
    const mesh = new THREE.Group();
    const ring = new THREE.Mesh(this.ring, this.materials[kind]);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.3;
    let body: THREE.Object3D;
    if (load) {
      // The gun itself, a little larger so that it is easy to spot.
      body = enemyGunModel(load.gun).group;
      body.scale.setScalar(1.5);
    } else if (kind === "armour" || kind === "grenade") {
      const model = kind === "armour" ? this.plate : this.grenade;
      body = new THREE.Group().add(
        ...model.body.map((g) => new THREE.Mesh(g, this.materials[kind])),
        ...model.detail.map((g) => new THREE.Mesh(g, this.dark)),
      );
    } else body = new THREE.Mesh(this.geometry, this.materials[kind]);
    mesh.add(body, ring);
    mesh.position.copy(point);
    this.scene.add(mesh);
    this.items.push({ kind, load, mesh, age: 0, touching: false });
  }

  /** `take` returns false when the player has no use for it yet. */
  update(
    dt: number,
    feet: THREE.Vector3,
    take: (kind: PickupKind["kind"], load?: GunAmmo) => boolean,
    refused: (kind: PickupKind["kind"], load?: GunAmmo) => void,
  ) {
    this.items = this.items.filter((item) => {
      item.age += dt;
      const box = item.mesh.children[0];
      box.rotation.y += dt * 2.4;
      box.position.y = Math.sin(item.age * 3) * 0.08;
      const near =
        Math.hypot(
          item.mesh.position.x - feet.x,
          item.mesh.position.z - feet.z,
        ) < 1.1 && Math.abs(item.mesh.position.y - 0.4 - feet.y) < 1.5;
      const taken = near && take(item.kind, item.load);
      const lifetime = item.kind === "ammo" ? AMMO_LIFETIME : LIFETIME;
      if (taken || item.age > lifetime) {
        item.mesh.removeFromParent();
        return false;
      }
      if (near && !item.touching) refused(item.kind, item.load);
      item.touching = near;
      return true;
    });
  }

  clear() {
    for (const item of this.items) item.mesh.removeFromParent();
    this.items = [];
  }

  dispose() {
    this.clear();
    this.geometry.dispose();
    this.ring.dispose();
    for (const model of [this.plate, this.grenade])
      for (const part of [...model.body, ...model.detail]) part.dispose();
    this.dark.dispose();
    for (const material of Object.values(this.materials)) material.dispose();
  }
}
