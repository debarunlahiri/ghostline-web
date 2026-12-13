import type { WeaponId } from "./arsenal";

export type Difficulty = "rookie" | "agent" | "phantom";

export type Phase = "menu" | "warmup" | "live" | "over";

export interface Settings {
  difficulty: Difficulty;
  sensitivity: number;
  volume: number;
  crosshair: string;
  /** Round length in seconds. */
  duration: number;
}

export const DEFAULT_SETTINGS: Settings = {
  difficulty: "agent",
  sensitivity: 1,
  volume: 0.6,
  crosshair: "#5dffb0",
  duration: 180,
};

export const DIFFICULTY = {
  rookie: { label: "Rookie", bots: 4, reaction: 1.1, accuracy: 0.25, damage: 5, speed: 2.1 },
  agent: { label: "Agent", bots: 6, reaction: 0.7, accuracy: 0.4, damage: 7, speed: 2.9 },
  phantom: { label: "Phantom", bots: 8, reaction: 0.45, accuracy: 0.55, damage: 9, speed: 3.6 },
} as const;

export const DURATIONS = [60, 120, 180, 300] as const;

/** Star targets grow with the round length. */
export const starScores = (duration: number) => [1500, 3000, 4500].map((score) => (score * duration) / 60);

/** Health starts to come back after this long without being hit. */
export const REGEN_DELAY = 4;
export const REGEN_PER_SECOND = 14;
export type HitZone = "head" | "body" | "legs";

export interface HudState {
  phase: Phase;
  paused: boolean;
  health: number;
  weapon: WeaponId;
  ammo: number;
  mag: number;
  reloading: boolean;
  timeLeft: number;
  duration: number;
  score: number;
  kills: number;
  headshots: number;
  shots: number;
  hits: number;
  ads: boolean;
  /** Crosshair gap in CSS pixels. */
  spread: number;
  hitMarker: { id: number; kind: "hit" | "head" | "kill" };
  /** angle: radians clockwise from straight ahead. */
  damage: { id: number; angle: number };
}

export const INITIAL_HUD: HudState = {
  phase: "menu",
  paused: false,
  health: 100,
  weapon: "rifle",
  ammo: 30,
  mag: 30,
  reloading: false,
  timeLeft: DEFAULT_SETTINGS.duration,
  duration: DEFAULT_SETTINGS.duration,
  score: 0,
  kills: 0,
  headshots: 0,
  shots: 0,
  hits: 0,
  ads: false,
  spread: 6,
  hitMarker: { id: 0, kind: "hit" },
  damage: { id: 0, angle: 0 },
};
