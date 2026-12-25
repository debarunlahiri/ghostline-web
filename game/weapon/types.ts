import * as THREE from "three";

export interface Model {
  group: THREE.Group;
  /** Muzzle position along -z. */
  muzzle: number;
  /** Height of the sight line, so aiming can centre it. */
  sight: number;
  hip: THREE.Vector3;
  adsZ: number;
  /** Slide, pump or bolt that cycles after a shot. */
  action: THREE.Group;
  actionTravel: number;
  actionDelay: number;
  actionTime: number;
  kick: number;
  reticle: THREE.MeshBasicMaterial | null;
  /** Where the ammo counter sits, on the side facing the player. */
  readout: THREE.Vector3;
  /** The left hand and the magazine (or shell), moved while reloading. */
  support: THREE.Group;
  mag: THREE.Group;
  /** How far the left hand travels from its grip to reach the magazine. */
  reach: THREE.Vector3;
  /** Loads one shell at a time and is pumped by the left hand. */
  shells?: boolean;
  /** The slide stays back until the reload is finished. */
  locksBack?: boolean;
  /** Size of the muzzle flash, length of its flame and height of the bore. */
  flash: number;
  tongue: number;
  bore: number;
  /** Barrel cluster that turns, on a rotary gun. */
  rotor?: THREE.Group;
}

export /** A side-view point: [z, y]. Negative z is toward the muzzle. */
type Point = [number, number];
