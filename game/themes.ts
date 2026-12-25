/**
 * The look and the twist of each sector. They take turns, so sector 8 is like
 * sector 1 again, with that sector's tougher enemies.
 */
export interface Theme {
  name: string;
  /** Said when the sector starts; "" for none. */
  twist: string;
  /** Multipliers on the sector's enemy numbers. */
  enemies: {
    reaction?: number;
    accuracy?: number;
    damage?: number;
    health?: number;
    speed?: number;
  };
  /** Enemies alive at once, on top of the usual. */
  extra: number;
  /** Multiplies the player's gravity. */
  gravity: number;
  /** Sky from straight up, through the horizon, to straight down. */
  sky: [string, string, string, string, string, string];
  fog: number;
  /** Multiplies the fog distances; below 1 is thicker. */
  clarity: number;
  ambient: number;
  /** How strong the light from all round is; it keeps shade readable. */
  fill: number;
  sun: number;
  sunStrength: number;
}

export const THEMES: Theme[] = [
  {
    name: "Dusk",
    twist: "",
    enemies: {},
    extra: 0,
    gravity: 1,
    sky: ["#0d1026", "#2b2850", "#a0607a", "#e8966a", "#5a4258", "#2a2338"],
    fog: 0x6e4a60,
    clarity: 1,
    ambient: 0xbfd4ff,
    fill: 1.6,
    sun: 0xffd2a8,
    sunStrength: 2.3,
  },
  {
    name: "Night raid",
    twist: "Slower to spot you, harder hits.",
    enemies: { reaction: 1.3, damage: 1.2 },
    extra: 0,
    gravity: 1,
    sky: ["#0b1230", "#1a2858", "#3a5590", "#6a88c0", "#2e4068", "#202c4a"],
    fog: 0x3a4c7a,
    clarity: 1.1,
    ambient: 0xd4deff,
    fill: 3,
    sun: 0xd8e4ff,
    sunStrength: 2.4,
  },
  {
    name: "Toxic haze",
    twist: "Thick fog spoils their aim.",
    enemies: { accuracy: 0.75 },
    extra: 0,
    gravity: 1,
    sky: ["#08140c", "#173620", "#4f7a32", "#a8c24a", "#3c5a2c", "#1a2a18"],
    fog: 0x4a6a34,
    clarity: 0.65,
    ambient: 0xc8ffb8,
    fill: 1.9,
    sun: 0xe4ff9a,
    sunStrength: 1.8,
  },
  {
    name: "Sunrise rush",
    twist: "Faster enemies, thinner armour.",
    enemies: { speed: 1.2, health: 0.85 },
    extra: 0,
    gravity: 1,
    sky: ["#3a5a9c", "#7ea6d8", "#f2c49a", "#ffe2a8", "#b08a78", "#5a4a50"],
    fog: 0xc99a88,
    clarity: 1.2,
    ambient: 0xfff0e0,
    fill: 1.6,
    sun: 0xffe0a0,
    sunStrength: 2.8,
  },
  {
    name: "Low gravity",
    twist: "Jump higher and fall softly.",
    // Floating makes an easy target, so they aim worse to make up for it.
    enemies: { accuracy: 0.75 },
    extra: 0,
    gravity: 0.7,
    sky: ["#05010f", "#1c0b3c", "#5a2a8a", "#b066d8", "#2e1650", "#140a26"],
    fog: 0x4a2470,
    clarity: 1,
    ambient: 0xead8ff,
    fill: 2.4,
    sun: 0xff9ae8,
    sunStrength: 2.4,
  },
  {
    name: "Whiteout",
    twist: "Armoured enemies, moving slowly.",
    enemies: { health: 1.05, speed: 0.85 },
    extra: 0,
    gravity: 1,
    sky: ["#5a7088", "#8fa4ba", "#c4d2e0", "#eef4fa", "#a8b6c6", "#6a7888"],
    fog: 0xb4c2d2,
    clarity: 0.65,
    ambient: 0xe8f4ff,
    fill: 1.6,
    sun: 0xffffff,
    sunStrength: 1.9,
  },
  {
    name: "Red alert",
    twist: "A swarm of weaker enemies.",
    enemies: { health: 0.75 },
    extra: 3,
    gravity: 1,
    sky: ["#120204", "#38070c", "#8a1418", "#ff5a2a", "#4a1014", "#1e080a"],
    fog: 0x6a1a18,
    clarity: 0.8,
    ambient: 0xffd4c8,
    fill: 2.3,
    sun: 0xff7a4a,
    sunStrength: 2.5,
  },
];

export const themeFor = (sector: number) =>
  THEMES[(sector - 1) % THEMES.length];
