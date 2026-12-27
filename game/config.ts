import type { WeaponId } from "./arsenal";
import { DEFAULT_BINDINGS, type Bindings } from "./controls";
import { DEFAULT_SETUP, type SniperSetup } from "./sniper/loadout";
import type { SniperHud } from "./sniper/types";

export type Difficulty = "rookie" | "agent" | "phantom";

export type Phase = "menu" | "warmup" | "live" | "over";

/**
 * freeroam: the open district until you go down. timed: the training bay against
 * the clock. sniper: pick off the goons in the war zone from a rooftop.
 */
export type Mode = "freeroam" | "timed" | "sniper";

/** The maps free roam can be played on. */
export const MAPS = {
  district: {
    label: "District",
    blurb: "Roam the district's rooftops and survive.",
  },
  dockyard: {
    label: "Dockyard",
    blurb: "Hold the harbour: freighter, warehouse and rail yard.",
  },
} as const;

export type MapId = keyof typeof MAPS;

/** Graphics presets. Auto changes the resolution to hold a smooth frame rate. */
export const QUALITY = {
  auto: { label: "Auto", maxBots: 11 },
  low: { label: "Low", maxBots: 6 },
  high: { label: "High", maxBots: 11 },
} as const;

export type Quality = keyof typeof QUALITY;

/** How many sparks, dust puffs and bullet holes are drawn. */
export const EFFECTS = {
  full: { label: "Full" },
  reduced: { label: "Reduced" },
} as const;

export type EffectsDetail = keyof typeof EFFECTS;

/** Vertical field of view from the hip, in degrees. */
export const FOV_RANGE = { min: 65, max: 95 } as const;
export const BRIGHTNESS_RANGE = { min: 0.6, max: 1.6 } as const;

export interface Settings {
  quality: Quality;
  fov: number;
  brightness: number;
  shadows: boolean;
  glow: boolean;
  effects: EffectsDetail;
  showFps: boolean;
  bindings: Bindings;
  mode: Mode;
  /** Used by free roam; a timed session is always in the training bay. */
  map: MapId;
  difficulty: Difficulty;
  sensitivity: number;
  /** Multiplies the sensitivity while aiming. */
  aimSensitivity: number;
  invertY: boolean;
  /** Reload an empty magazine without being asked. */
  autoReload: boolean;
  /** Press to go prone and again to get up, or stay prone only while held. */
  proneMode: "toggle" | "hold";
  crosshairSize: number;
  crosshairDot: boolean;
  volume: number;
  /** For the songs; game sounds have their own. */
  musicVolume: number;
  crosshair: string;
  /** Round length in seconds. */
  duration: number;
  /** Attachments on the sniper rifle. */
  sniper: SniperSetup;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: "auto",
  fov: 74,
  brightness: 1,
  shadows: true,
  glow: false,
  effects: "full",
  showFps: false,
  bindings: DEFAULT_BINDINGS,
  mode: "freeroam",
  map: "district",
  difficulty: "agent",
  sensitivity: 1,
  aimSensitivity: 1,
  invertY: false,
  autoReload: true,
  proneMode: "toggle",
  crosshairSize: 1,
  crosshairDot: true,
  volume: 0.6,
  musicVolume: 0.6,
  crosshair: "#5dffb0",
  duration: 180,
  sniper: DEFAULT_SETUP,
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
/** At or below this, the lights and the screen edge warn that you are losing. */
export const LOW_HEALTH = 35;
export type HitZone = "head" | "body" | "legs";

export interface HudState {
  phase: Phase;
  mode: Mode;
  paused: boolean;
  /** Frames drawn per second, averaged; 0 until first measured. */
  fps: number;
  health: number;
  armour: number;
  /** The juggernaut's health, 0 to 1; 0 when there is none. */
  boss: number;
  /** The player is in the juggernaut suit. */
  juggernaut: boolean;
  /** Dev tools were used this round, so its score does not count. */
  dev: boolean;
  /** Every sector has been cleared. */
  won: boolean;
  /** The last sector has just fallen: plays the transition. */
  cleared: boolean;
  /** Spare plates carried, and how far the one going in has got, 0 to 1. */
  plates: number;
  plating: number;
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
  hitMarker: { id: number; kind: "hit" | "armour" | "head" | "kill" };
  /** angle: radians clockwise from straight ahead. */
  damage: { id: number; angle: number };
  /** What the last grenade to catch you took. */
  blast: { id: number; health: number; armour: number };
  /** Spare rounds for the held weapon; -1 means unlimited. */
  reserve: number;
  grenades: number;
  /** Shells for the rifle's underbarrel launcher. */
  shells: number;
  sector: number;
  sectorKills: number;
  quota: number;
  combo: number;
  elapsed: number;
  announce: { id: number; title: string; detail: string };
  feed: { id: number; text: string };
  /** Direction to a nearby enemy grenade, or null. */
  threat: number | null;
  /** Set in sniper mode only. */
  sniper: SniperHud | null;
}

export const INITIAL_HUD: HudState = {
  phase: "menu",
  mode: DEFAULT_SETTINGS.mode,
  paused: false,
  fps: 0,
  health: 100,
  armour: 0,
  boss: 0,
  juggernaut: false,
  dev: false,
  won: false,
  cleared: false,
  plates: 0,
  plating: 0,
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
  blast: { id: 0, health: 0, armour: 0 },
  reserve: -1,
  grenades: 3,
  shells: 2,
  sector: 1,
  sectorKills: 0,
  quota: 4,
  combo: 1,
  elapsed: 0,
  announce: { id: 0, title: "", detail: "" },
  feed: { id: 0, text: "" },
  threat: null,
  sniper: null,
};

/** Armour takes hits in full until it is used up, as in Warzone. */
export const ARMOUR = {
  /** Three plates' worth worn at once. */
  max: 150,
  plate: 50,
  /** Spare plates that can be carried. */
  carry: 5,
  /** Seconds to slot one in. */
  seconds: 1.3,
};
