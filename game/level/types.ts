import * as THREE from "three";
import type { Bounds } from "../nav";
import type { Theme } from "../themes";
import type { Substance } from "../sniper/physics";

export interface Level {
  /** Everything visible, so levels can be swapped. */
  group: THREE.Group;
  /** Axis-aligned solids used for movement, bullets and line of sight. */
  solids: THREE.Box3[];
  spawns: THREE.Vector3[];
  start: THREE.Vector3;
  bounds: Bounds;
  sky: THREE.Color | THREE.Texture;
  fog: THREE.Fog;
  /** The one light that can cast shadows. */
  sun: THREE.DirectionalLight;
  /** Recolours the level for a sector. `sky` may be a new object afterwards. */
  setTheme(theme: Theme): void;
  dispose(): void;
}

export const PLAYER_START = new THREE.Vector3(0, 0, 28);

/** Crossing this z (toward -z) leaves the start corridor and starts the clock. */
export const GATE_Z = 18;

/** What each solid is made of, for the ones a sniper round might go through. */
export const SUBSTANCE = new WeakMap<THREE.Box3, Substance>();

/** Solids that ring and throw more sparks when shot. */
export const METAL = new WeakSet<THREE.Box3>();
