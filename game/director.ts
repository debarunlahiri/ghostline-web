import { FINALE_SECONDS, INTRO_SECONDS } from "./audio/finale";
import * as THREE from "three";
import {
  sectorRules,
  SUIT_SECTOR,
  type ArchetypeId,
  type SectorRules,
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

  constructor(private difficulty: Difficulty) {
    this.rules = sectorRules(1, difficulty);
  }

  /** Counts a kill and returns its score. */
  kill(base: number, bonus: number) {
    if (this.comboTime > 0) this.combo = Math.min(MAX_COMBO, this.combo + 1);
    this.comboTime = COMBO_SECONDS;
    const score = (base + bonus) * this.combo;
    if (this.breather === 0) {
      this.sectorKills += 1;
      if (this.sectorKills >= this.rules.quota) this.breather =
          this.rules.sector === SUIT_SECTOR
            ? INTRO_SECONDS + FINALE_SECONDS
            : BREAK_SECONDS;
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

interface Pickup extends PickupKind {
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
const LIFETIME = 25;

/** Supplies that enemies drop. Walk over them to collect. */
export class Pickups {
  private items: Pickup[] = [];
  private readonly geometry = new THREE.BoxGeometry(0.26, 0.26, 0.26);
  private readonly ring = new THREE.TorusGeometry(0.3, 0.015, 6, 24);
  /** Armour lies as a flat plate, to tell it from the supply boxes. */
  private readonly plate = new THREE.BoxGeometry(0.3, 0.36, 0.07);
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

  drop(point: THREE.Vector3, kind: PickupKind["kind"]) {
    const mesh = new THREE.Group();
    const ring = new THREE.Mesh(this.ring, this.materials[kind]);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.3;
    const shape = kind === "armour" ? this.plate : this.geometry;
    mesh.add(new THREE.Mesh(shape, this.materials[kind]), ring);
    mesh.position.copy(point);
    this.scene.add(mesh);
    this.items.push({ kind, mesh, age: 0, touching: false });
  }

  /** `take` returns false when the player has no use for it yet. */
  update(
    dt: number,
    feet: THREE.Vector3,
    take: (kind: PickupKind["kind"]) => boolean,
    refused: (kind: PickupKind["kind"]) => void,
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
      const taken = near && take(item.kind);
      if (taken || item.age > LIFETIME) {
        item.mesh.removeFromParent();
        return false;
      }
      if (near && !item.touching) refused(item.kind);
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
    this.plate.dispose();
    for (const material of Object.values(this.materials)) material.dispose();
  }
}
