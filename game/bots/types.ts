import type { BossEvent } from "./boss";
import type { Habits } from "./habits";
import * as THREE from "three";
import type { Motion } from "../animator";
import type { WeaponId } from "../arsenal";
import type { NavGrid } from "../nav";
import type { SectorRules } from "../enemies";
import type { Bot } from ".";

export const TOSS_SECONDS = 0.8;
/** How long the drop-in takes, and how high it starts. */
export const SPAWN_SECONDS = 1.1;
export const SPAWN_HEIGHT = 3.2;
export const ROLL_SECONDS = 0.55;
export const SLIDE_SECONDS = 0.7;
export const GRAVITY = 16;
/** A little narrower than the routes are planned for, so corners do not snag. */
export const BODY_RADIUS = 0.26;
/** Enemies in sight of the player stay at least this far off. */
export const PERSONAL_SPACE = 3.5;
export const BACK_OFF_SPEED = 1.6;

export interface BotWorld {
  eye: THREE.Vector3;
  /** Where the player is looking through a sniper scope, or null. */
  scope: THREE.Vector3 | null;
  /** Where the player is looking while shooting, or null when not. */
  firing: THREE.Vector3 | null;
  playerFeet: THREE.Vector3;
  playerSpeed: number;
  /** What has been learned about how the player moves. */
  habits: Habits;
  /** The player is low and slow: a chance to stop and take careful aim. */
  easyTarget: boolean;
  /** The player is crouched or prone, so easier to aim at than on the run. */
  playerCrouched: boolean;
  rules: SectorRules;
  solids: THREE.Box3[];
  combat: boolean;
  nav: NavGrid;
  bots: Bot[];
}

export interface BotAction {
  /** Gunfire this frame. */
  shot?: {
    sound: WeaponId;
    hits: number;
    pellets: number;
    damage: number;
    distance: number;
    muzzle: THREE.Vector3;
    /** The shooter's chest, which the gun is held out from. */
    body: THREE.Vector3;
  };
  /** Grenades leaving the hand this frame. */
  grenades?: { from: THREE.Vector3; velocity: THREE.Vector3 }[];
  boss?: BossEvent;
}

export interface Traversal {
  motion: Motion;
  from: THREE.Vector3;
  to: THREE.Vector3;
  time: number;
  duration: number;
}

/** How far sideways leaning carries the gun. */
export const LEAN_REACH = 0.33;
