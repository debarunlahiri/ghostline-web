import type { WeaponId } from "./arsenal";

export type Difficulty = "rookie" | "agent" | "phantom";

export type Phase = "menu" | "warmup" | "live" | "over";

/** freeroam: the open district until you go down. timed: the training bay against the clock. */
export type Mode = "freeroam" | "timed";

/** Graphics presets. Auto changes the resolution to hold a smooth frame rate. */
export const QUALITY = {
  auto: { label: "Auto", maxBots: 11 },
  low: { label: "Low", maxBots: 6 },
  high: { label: "High", maxBots: 11 },
} as const;

export type Quality = keyof typeof QUALITY;

export interface Settings {
  quality: Quality;
  mode: Mode;
  difficulty: Difficulty;
  sensitivity: number;
  volume: number;
  crosshair: string;
  /** Round length in seconds. */
  duration: number;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: "auto",
  mode: "freeroam",
  difficulty: "agent",
  sensitivity: 1,
  volume: 0.6,
  crosshair: "#5dffb0",
  duration: 180,
};

export const DIFFICULTY = {
  // The first sector's numbers come from these; later sectors ramp up from them.
  rookie: {
    label: "Rookie",
    bots: 3,
    reaction: 1.1,
    accuracy: 0.25,
    damage: 5,
    speed: 2.3,
  },
  agent: {
    label: "Agent",
    bots: 4,
    reaction: 0.75,
    accuracy: 0.4,
    damage: 7,
    speed: 2.9,
  },
  phantom: {
    label: "Phantom",
    bots: 6,
    reaction: 0.5,
    accuracy: 0.55,
    damage: 9,
    speed: 3.4,
  },
} as const;

export const DURATIONS = [60, 120, 180, 300] as const;

/** Star targets grow with the round length. */
export const starScores = (duration: number) =>
  [1500, 3000, 4500].map((score) => (score * duration) / 60);

/** Health does not come back on its own; each kill returns this much. */
export const HEALTH_PER_KILL = 25;
export type HitZone = "head" | "body" | "legs";

export interface HudState {
  phase: Phase;
  mode: Mode;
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
  /** Spare rounds for the held weapon; -1 means unlimited. */
  reserve: number;
  grenades: number;
  sector: number;
  sectorKills: number;
  quota: number;
  combo: number;
  elapsed: number;
  announce: { id: number; title: string; detail: string };
  feed: { id: number; text: string };
  /** Direction to a nearby enemy grenade, or null. */
  threat: number | null;
}

export const INITIAL_HUD: HudState = {
  phase: "menu",
  mode: DEFAULT_SETTINGS.mode,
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
  reserve: -1,
  grenades: 3,
  sector: 1,
  sectorKills: 0,
  quota: 4,
  combo: 1,
  elapsed: 0,
  announce: { id: 0, title: "", detail: "" },
  feed: { id: 0, text: "" },
  threat: null,
};
