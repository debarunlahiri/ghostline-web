import * as THREE from "three";
import type { Sound } from "../audio";
import type { HudState, Settings } from "../config";
import type { Effects } from "../effects";
import type { WarzoneLevel } from "../level/warzone";
import type { SniperHud } from "./types";
import type { NavGrid } from "../nav";
import { firstBlock } from "../bots/sight";
import type { Player } from "../player";
import type { Weapon } from "../weapon";
import { SniperBallistics } from "./ballistics";
import { CARBINE, CARBINE_ROUND, Carbine } from "./carbine";
import {
  atmosphere,
  muzzleVelocity,
  stability,
  zeroAngle,
  type Air,
  type Load,
} from "./physics";
import { Crowd, RULES } from "./crowd";
import { Handling } from "./handling";
import {
  AMMO,
  BARRELS,
  CARBINE_MUZZLES,
  MAGAZINES,
  SCOPES,
  STOCKS,
  SUPPORTS,
  SUPPRESSORS,
  type SniperSetup,
} from "./loadout";
import { ZEROS, RESERVE } from "./tuning";

export interface MissionContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  level: WarzoneLevel;
  nav: NavGrid;
  effects: Effects;
  sound: Sound;
  player: Player;
  weapon: Weapon;
  settings: Settings;
  setup: SniperSetup;
  /** Read afresh each time, since a new round replaces it. */
  hud(): HudState;
  announce(title: string, detail: string): void;
  hurt(damage: number, from: THREE.Vector3): void;
  heal(amount: number): void;
  infiniteAmmo(): boolean;
  /** Puts the other rifle in the shooter's hands. */
  equip(id: "sniper" | "rifle"): void;
}

/** The state of one sniper round, and how it is set up. */
export abstract class MissionBase {
  /** How far the sights sit from where the mouse points, radians. */
  aimPitch = 0;
  aimYaw = 0;
  protected readonly crowd: Crowd;
  protected readonly ballistics: SniperBallistics;
  protected readonly raycaster = new THREE.Raycaster();
  protected readonly scope;
  protected readonly suppressor;
  protected readonly ammo;
  protected readonly support;
  protected readonly stock;
  protected readonly magazine;
  protected readonly barrel;
  protected readonly load: Load;
  protected readonly air: Air;
  protected shot: SniperHud["shot"] = null;
  protected readonly carbineMuzzle;
  protected readonly carbine: Carbine;
  protected readonly carbineLoad: Load;
  protected readonly carbineZero: number;
  protected arms: "sniper" | "ar" = "sniper";
  protected swapping = 0;
  protected triggerHeld = false;
  protected mag: number;
  protected reserve = RESERVE;
  protected cooldown = 0;
  protected reloadTime = 0;
  protected pulled = 0;
  protected bolting = false;
  protected zoom: number;
  protected zero = 0;
  protected zeroElevation: number;
  protected focus = 100;
  /** The focus knob has been turned by hand, so it stays where it was put. */
  protected manualFocus = false;
  protected range: number | null = null;
  protected rangeWait = 0;
  protected readonly handling = new Handling();
  protected time = Math.random() * 100;
  protected breath = 1;
  /** How far the rifle has come up to the eye, 0 to 1. */
  protected raised = 0;
  protected holding = false;
  protected winded = false;
  protected held = 0;
  protected heart = 68;
  protected beat = 0;
  protected stress = 0;
  protected lastHealth = 100;
  protected sinceHurt = 99;
  protected readonly wind = new THREE.Vector3();
  protected readonly windSpeed: number;
  protected readonly windHeading: number;
  /** Things on their way: sound, and enemy bullets still in the air. */
  protected pending: { at: number; run: () => void }[] = [];
  protected civiliansHit = 0;
  protected longest = 0;
  protected over = 0;

  constructor(protected readonly context: MissionContext) {
    const { setup, level, nav, scene, effects, settings } = context;
    this.scope = SCOPES[setup.scope];
    this.suppressor = SUPPRESSORS[setup.suppressor];
    this.ammo = AMMO[setup.ammo];
    this.support = SUPPORTS[setup.support];
    this.stock = STOCKS[setup.stock];
    this.magazine = MAGAZINES[setup.magazine];
    this.barrel = BARRELS[setup.barrel];
    this.carbineMuzzle = CARBINE_MUZZLES[setup.carbine];
    this.carbine = new Carbine(this.carbineMuzzle);
    // Today's weather, somewhere in the northern or southern hemisphere.
    this.air = atmosphere({
      celsius: -5 + Math.random() * 43,
      altitude: Math.random() * 1600,
      humidity: 0.15 + Math.random() * 0.75,
      latitude: (Math.random() < 0.8 ? 1 : -1) * (15 + Math.random() * 45),
      bearing: Math.random() * Math.PI * 2,
    });
    context.sound.speedOfSound = this.air.speedOfSound;
    const velocity =
      muzzleVelocity(this.ammo, this.barrel.metres, this.air.celsius) *
      this.suppressor.velocity;
    this.load = {
      cartridge: this.ammo,
      velocity,
      stability: stability(this.ammo, velocity, this.air),
    };
    const carbineVelocity = muzzleVelocity(
      CARBINE_ROUND,
      CARBINE.barrel,
      this.air.celsius,
    );
    this.carbineLoad = {
      cartridge: CARBINE_ROUND,
      velocity: carbineVelocity,
      stability: stability(CARBINE_ROUND, carbineVelocity, this.air),
    };
    this.carbineZero = zeroAngle(this.carbineLoad, this.air, 100);
    this.mag = this.magazine.size;
    this.zoom = this.scope.min;
    this.zeroElevation = zeroAngle(this.load, this.air, ZEROS[this.zero]);
    const [calm, rough] = RULES[settings.difficulty].wind;
    this.windSpeed = calm + Math.random() * (rough - calm);
    // Mostly across the line of fire, from one side or the other.
    this.windHeading =
      (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.4;
    this.ballistics = new SniperBallistics(effects, this.air);
    this.crowd = new Crowd(scene, level, nav, settings.difficulty, {
      announce: (title, detail) => context.announce(title, detail),
      siren: () => context.sound.siren(),
      gunfire: (muzzle, landed, damage, targets) => {
        const { solids } = context.level;
        for (const target of targets) {
          const block = firstBlock(muzzle, target, solids);
          effects.tracer(muzzle, block?.point ?? target, "enemy", 3);
          if (block) effects.impact(block.point, "wall");
        }
        effects.muzzleFlash(muzzle, context.player.eye);
        const distance = muzzle.distanceTo(context.player.position);
        context.sound.distantShot(distance);
        // The bullet outruns its own report: it strikes or snaps past first.
        this.later(distance / 750, () => {
          if (landed > 0) context.hurt(damage * landed, muzzle);
          else context.sound.crack();
        });
      },
    });
    // So the sniper HUD is up before the first frame of play.
    const hud = context.hud();
    hud.weapon = "sniper";
    hud.ammo = hud.mag = this.mag;
    hud.reserve = this.reserve;
    this.blowWind();
    this.report(0, false);
  }

  /** True when aiming means looking through glass, not over a red dot. */
  get scoped() {
    return this.arms === "sniper";
  }

  protected abstract report(dt: number, ads: boolean): void;

  protected later(seconds: number, run: () => void) {
    this.pending.push({ at: this.time + seconds, run });
  }

  protected blowWind() {
    const gust =
      1 + Math.sin(this.time * 0.37) * 0.22 + Math.sin(this.time * 1.3) * 0.08;
    const heading = this.windHeading + Math.sin(this.time * 0.11) * 0.25;
    const speed = this.windSpeed * gust;
    this.wind.set(Math.cos(heading) * speed, 0, Math.sin(heading) * speed);
  }
}
