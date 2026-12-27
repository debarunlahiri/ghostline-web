export type Alert = "unaware" | "suspicious" | "searching" | "detected";

/** What the sniper HUD draws, on top of the usual health and score. */
export interface SniperHud {
  /** How far the eye sits off the middle of the scope, -1 to 1. */
  eyeX: number;
  eyeY: number;
  /** Where the chest is in a breath, 0 empty to 1 full. */
  lungs: number;
  zoom: number;
  /** Size of one milliradian in the scope drawing's units. */
  milUnits: number;
  /** Distance the sights are set for, metres. */
  zero: number;
  /** Where the focus knob was set by hand, metres; null while automatic. */
  focus: number | null;
  /** How soft the target looks through the scope, pixels. */
  blur: number;
  /** Laser range to whatever is under the crosshair, or null. */
  range: number | null;
  /** Mils to hold above and into the wind, from the ballistic computer. */
  hold: { up: number; right: number } | null;
  /** `angle` is radians clockwise from the way you face: where it blows to. */
  wind: { speed: number; angle: number; exact: boolean };
  /** Air left to hold, 0 to 1. */
  breath: number;
  holding: boolean;
  winded: boolean;
  /** Beats a minute. */
  heart: number;
  goons: number;
  civilians: number;
  civiliansHit: number;
  /** How close the sharpest goon is to making you out, 0 to 1. */
  awareness: number;
  status: Alert;
  /** A goon is on the radio; stop him before this reaches 0. */
  calling: number;
  /** Longest kill, metres. */
  longest: number;
  ammoName: string;
  /** Which rifle is in hand. */
  arms: "sniper" | "ar";
  /** The assault rifle's barrel: °C, growth in mm, and shot spread in mils. */
  barrel: number;
  growth: number;
  spread: number | null;
  /** The last bullet's arrival, for a few seconds after it. */
  shot: {
    until: number;
    distance: number;
    time: number;
    speed: number;
    mach: number;
    energy: number;
    momentum: number;
    /** Fall below the sight line and drift to the right of it, metres. */
    drop: number;
    drift: number;
    /** Turns a second. */
    spin: number;
    deflected: boolean;
  } | null;
  weather: {
    celsius: number;
    hectopascals: number;
    humidity: number;
    density: number;
    speedOfSound: number;
    latitude: number;
    muzzle: number;
    stability: number;
    reynolds: number;
  };
}
