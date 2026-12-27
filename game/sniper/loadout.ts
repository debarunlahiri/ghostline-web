/**
 * The sniper rifle's attachment slots. A scope and a suppressor are always
 * mounted; which ones, and everything else, is chosen on the main menu.
 */

interface Part {
  label: string;
  detail: string;
}

export const SCOPES = {
  hunter: {
    label: "3-9×",
    detail: "Light and wide: quick to find targets",
    min: 3,
    max: 9,
    sway: 0.92,
    glint: 0.7,
  },
  marksman: {
    label: "4-16×",
    detail: "The all-round choice",
    min: 4,
    max: 16,
    sway: 1,
    glint: 1,
  },
  precision: {
    label: "5-25×",
    detail: "Reaches far; heavy and glints more",
    min: 5,
    max: 25,
    sway: 1.1,
    glint: 1.35,
  },
} as const;

export const SUPPRESSORS = {
  full: {
    label: "Full length",
    detail: "Quietest, a little more weight",
    noise: 55,
    sway: 1.06,
    recoil: 0.85,
    velocity: 0.99,
  },
  compact: {
    label: "Compact",
    detail: "Handier but louder",
    noise: 110,
    sway: 0.95,
    recoil: 1,
    velocity: 1,
  },
} as const;

/** Mass in kg, sizes in m, `bc` is the G7 ballistic coefficient. */
export const AMMO = {
  ball: {
    label: ".308 Ball",
    detail: "147 gr, fast and light",
    noise: 1,
    mass: 0.00953,
    calibre: 0.00782,
    length: 0.0286,
    powder: 0.003,
    bc: 0.2,
    velocity: 840,
    twist: 0.279,
  },
  match: {
    label: ".308 Match",
    detail: "175 gr: less drop and wind",
    noise: 1,
    mass: 0.01134,
    calibre: 0.00782,
    length: 0.0315,
    powder: 0.0028,
    bc: 0.243,
    velocity: 790,
    twist: 0.279,
  },
  magnum: {
    label: ".338 Magnum",
    detail: "250 gr: hits hardest, kicks and carries far",
    noise: 1.35,
    mass: 0.0162,
    calibre: 0.0086,
    length: 0.0368,
    powder: 0.0059,
    bc: 0.31,
    velocity: 905,
    twist: 0.254,
  },
  subsonic: {
    label: "Subsonic",
    detail: "No crack and near silent; drops like a stone",
    noise: 0.35,
    mass: 0.01296,
    calibre: 0.00782,
    length: 0.037,
    powder: 0.0007,
    bc: 0.3,
    velocity: 320,
    twist: 0.2032,
  },
} as const;

/** What is screwed onto the assault rifle. */
export const CARBINE_MUZZLES = {
  suppressor: {
    label: "Suppressor",
    detail: "Heard much less far and kicks softer, but runs hotter",
    noise: 0.22,
    recoil: 0.8,
    heat: 1.25,
  },
  bare: {
    label: "Bare muzzle",
    detail: "Cooler, and heard right across the town",
    noise: 1,
    recoil: 1,
    heat: 1,
  },
} as const;

/** Longer gives the gas more room to expand: faster, but clumsier. */
export const BARRELS = {
  short: {
    label: '16" short',
    detail: "Handy, but slower and louder",
    metres: 0.406,
    noise: 1.2,
    sway: 0.92,
    weight: -0.5,
    mobility: 1.06,
  },
  standard: {
    label: '24" standard',
    detail: "The figures the cartridge is rated at",
    metres: 0.61,
    noise: 1,
    sway: 1,
    weight: 0,
    mobility: 1,
  },
  long: {
    label: '27" long',
    detail: "Fastest and steadiest to hold, slow to carry",
    metres: 0.686,
    noise: 0.94,
    sway: 0.96,
    weight: 0.5,
    mobility: 0.93,
  },
} as const;

/** Sway multipliers by stance. */
export const SUPPORTS = {
  bipod: {
    label: "Bipod",
    detail: "Rock steady lying down",
    stand: 1,
    crouch: 0.9,
    prone: 0.3,
  },
  tripod: {
    label: "Tripod",
    detail: "Best for a still, crouched shooter",
    stand: 1,
    crouch: 0.42,
    prone: 0.65,
  },
  sling: {
    label: "Sling",
    detail: "Helps a little in every stance",
    stand: 0.68,
    crouch: 0.68,
    prone: 0.68,
  },
} as const;

export const STOCKS = {
  cheek: {
    label: "Cheek riser",
    detail: "Steadier sight picture",
    sway: 0.82,
    recoil: 1,
    mobility: 0.85,
  },
  pad: {
    label: "Recoil pad",
    detail: "Far less kick",
    sway: 1,
    recoil: 0.6,
    mobility: 0.85,
  },
  skeleton: {
    label: "Skeleton",
    detail: "Move faster when relocating",
    sway: 1.08,
    recoil: 1.1,
    mobility: 1,
  },
} as const;

export const MAGAZINES = {
  five: { label: "5 rounds", detail: "Quick to change", size: 5, reload: 2.4 },
  ten: {
    label: "10 rounds",
    detail: "Slower to change",
    size: 10,
    reload: 3.4,
  },
} as const;

export const ACCESSORIES = {
  computer: {
    label: "Ballistic computer",
    detail: "Range, drop and wind hold in mils",
  },
  rangefinder: {
    label: "Rangefinder + breathing coach",
    detail: "Range, and a third longer breath hold",
  },
  windmeter: { label: "Wind meter", detail: "Exact wind speed, and range" },
  killflash: {
    label: "Anti-glint hood",
    detail: "Your lens does not give you away",
  },
} as const;

export const SLOTS = {
  scope: { title: "Scope", parts: SCOPES },
  suppressor: { title: "Suppressor", parts: SUPPRESSORS },
  ammo: { title: "Ammunition", parts: AMMO },
  barrel: { title: "Barrel", parts: BARRELS },
  carbine: { title: "AR muzzle", parts: CARBINE_MUZZLES },
  support: { title: "Support", parts: SUPPORTS },
  stock: { title: "Stock", parts: STOCKS },
  magazine: { title: "Magazine", parts: MAGAZINES },
  accessory: { title: "Accessory", parts: ACCESSORIES },
} satisfies Record<string, { title: string; parts: Record<string, Part> }>;

export type SlotId = keyof typeof SLOTS;

export type SniperSetup = {
  [Slot in SlotId]: keyof (typeof SLOTS)[Slot]["parts"];
};

export const DEFAULT_SETUP: SniperSetup = {
  scope: "marksman",
  suppressor: "full",
  ammo: "match",
  barrel: "standard",
  carbine: "suppressor",
  support: "bipod",
  stock: "cheek",
  magazine: "five",
  accessory: "computer",
};

/** Makes a usable set from whatever was saved. */
export function loadSetup(saved: unknown): SniperSetup {
  const stored = (saved ?? {}) as Partial<Record<SlotId, unknown>>;
  const next: Record<string, string> = { ...DEFAULT_SETUP };
  for (const slot of Object.keys(SLOTS) as SlotId[]) {
    const value = stored[slot];
    if (typeof value === "string" && Object.hasOwn(SLOTS[slot].parts, value))
      next[slot] = value;
  }
  return next as SniperSetup;
}
