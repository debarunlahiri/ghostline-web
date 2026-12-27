import * as THREE from "three";
import { SUIT_SECTOR } from "../enemies";
import { Disco } from "../disco";
import { Fireworks } from "../fireworks";
import type { PickupKind } from "../director";
import { Habits } from "../bots/habits";
import type { WeaponId } from "../arsenal";
import { Sound } from "../audio";
import { isTouchDevice } from "../touch";
import { Ballistics } from "../ballistics";
import { Bot } from "../bots";
import type { Action } from "../controls";
import {
  ARMOUR,
  DEFAULT_SETTINGS,
  INITIAL_HUD,
  type HudState,
  type MapId,
  type Settings,
  type HitZone,
} from "../config";
import { Animator } from "../animator";
import { Director, Pickups } from "../director";
import { Effects } from "../effects";
import { themeFor } from "../themes";
import type { SniperMission } from "../sniper/mission";
import { boostLamps, Glow } from "../glow";
import { Grenades } from "../grenades";
import type { Level } from "../level";
import { NavGrid } from "../nav";
import { Player } from "../player";
import { Rig } from "../rig";
import { Weapon } from "../weapon";
import { START_SCALE, fullMags, fullReserves } from "./constants";

export interface Cheats {
  godMode: boolean;
  infiniteAmmo: boolean;
}

export const NO_CHEATS: Cheats = { godMode: false, infiniteAmmo: false };

/** The state of a session, and the small helpers every part of it uses. */
export abstract class GameState {
  protected readonly renderer: THREE.WebGLRenderer;
  protected readonly scene = new THREE.Scene();

  protected readonly camera = new THREE.PerspectiveCamera(
    DEFAULT_SETTINGS.fov,
    1,
    0.05,
    160,
  );

  protected readonly levels: Partial<
    Record<MapId | "bay" | "warzone", { level: Level; nav: NavGrid }>
  > = {};

  protected level!: Level;
  /** The sniper round in progress; null in every other mode. */
  protected mission: SniperMission | null = null;
  protected nav!: NavGrid;
  protected readonly pickups: Pickups;
  protected readonly grenades: Grenades;
  protected readonly disco: Disco;
  protected readonly fireworks: Fireworks;

  /** The player's own legs, seen when looking down. */
  protected readonly legs: Rig;

  protected readonly legsAnimator: Animator;
  protected legsWait = 0;
  protected director = new Director(DEFAULT_SETTINGS.difficulty);
  protected reserves = fullReserves();
  protected meleeTime = 0;
  protected meleeLanded = false;
  protected tossTime = 0;
  protected thrown = false;
  protected quiet = 0;
  protected readonly player = new Player();
  protected readonly weapon: Weapon;
  protected readonly effects: Effects;
  protected readonly sound = new Sound();
  protected readonly ballistics: Ballistics;
  protected readonly abort = new AbortController();
  protected settings: Settings = { ...DEFAULT_SETTINGS };
  protected hud: HudState = { ...INITIAL_HUD };
  protected bots: Bot[] = [];
  protected keys = new Set<Action>();
  protected frame = 0;

  /** Played with fingers: there is no pointer lock, mouse or keyboard. */
  protected readonly touch = isTouchDevice();

  /** Built the first time glow is turned on. */
  protected glow: Glow | null = null;

  /** Seconds the lamps have been animating; 0 when they are still. */
  protected dance = 0;

  /** Time and frames counted toward the next FPS reading. */
  protected fpsTime = 0;

  protected fpsFrames = 0;

  /** Resolution chosen by auto quality, and the frames it is judged on. */
  protected autoScale = START_SCALE;

  protected frameTime = 0;
  protected frameCount = 0;
  protected smoothWindows = 0;
  protected lastTime = 0;
  protected hudTimer = 0;
  protected firing = false;
  protected aiming = false;
  protected fireCooldown = 0;
  protected reloadTime = 0;
  protected equipped: WeaponId = "rifle";
  protected previous: WeaponId = "pistol";
  protected magazines = fullMags();
  protected drawTime = 0;
  protected triggerBuffer = 0;

  /** How far a rotary gun's barrels are up to speed, 0 to 1. */
  protected spin = 0;

  protected lastWheel = 0;
  protected sprintOut = 0;
  protected respawnTimer = 0;

  /** Extra spread built up by sustained fire. */
  protected bloom = 0;

  /** Aim offset from recoil, on top of where the mouse points. */
  protected recoilPitch = 0;

  protected recoilYaw = 0;
  protected burstShots = 0;
  protected sinceShot = 1;
  protected punch = 0;
  protected health = 100;
  protected armour = 0;
  /** Seconds left on the plate going in; 0 when none is. */
  protected plateTime = 0;
  /** Supply caches dropped so far in the juggernaut fight. */
  protected caches = 0;
  /** The player is wearing the juggernaut suit. */
  protected juggernaut = false;
  /** Set from the dev tools; they last until turned off or the page reloads. */
  protected cheats: Cheats = { ...NO_CHEATS };
  /** Seconds before the suit can slam again. */
  protected slamWait = 0;
  /** Seconds before the launcher can fire again. */
  protected launcherWait = 0;
  /** The last beat of the finale that was acted on. */
  protected lastBeat = 0;
  /** Enemies dancing at the finale; they cannot be shot. */
  protected dancers: Bot[] = [];
  /** The grenade key is held and the throw is being lined up. */
  protected aimingThrow = false;
  protected habits = new Habits(DEFAULT_SETTINGS.difficulty);
  /** Kills since the last armour plate dropped. */
  protected plateless = 0;

  constructor(
    protected readonly container: HTMLElement,
    private readonly onHud: (hud: HudState) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      // Smoothed edges cost too much on machines with few cores.
      antialias: (navigator.hardwareConcurrency || 8) > 4,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.autoClear = false;
    // Costs nothing until a light casts a shadow.
    this.renderer.shadowMap.enabled = true;
    container.appendChild(this.renderer.domElement);

    this.camera.rotation.order = "YXZ";
    const cloth = new THREE.MeshLambertMaterial({ color: 0x343a2c });
    const armour = new THREE.MeshLambertMaterial({ color: 0x23252c });
    this.legs = new Rig({ cloth, armour, trim: armour }, null, true);
    this.legsAnimator = new Animator(this.legs);
    this.scene.add(this.legs.root);
    this.pickups = new Pickups(this.scene);
    this.grenades = new Grenades(this.scene);
    this.disco = new Disco(this.scene);
    this.fireworks = new Fireworks(this.scene);
    this.effects = new Effects(this.scene);
    this.ballistics = new Ballistics(this.effects);

    this.weapon = new Weapon(this.renderer);
  }

  protected announce(title: string, detail: string) {
    this.hud.announce = { id: this.hud.announce.id + 1, title, detail };
  }

  /**
   * Damages an enemy, and shows the number and any armour breaking. `at` is
   * where the blow landed.
   */
  protected damageBot(
    bot: Bot,
    damage: number,
    zone: HitZone,
    from: THREE.Vector3,
    stun = 0,
    blast = false,
  ) {
    const before = bot.plates;
    const killed = bot.hit(damage, zone, from, stun);
    const armoured = before > 0;
    this.effects.damageNumber(bot, damage, zone === "head", armoured, blast);
    if (armoured && bot.plates === 0) this.effects.armourBreak(bot.chest);
    if (bot.type.id === "juggernaut" && !killed)
      this.supplyFight(bot.healthLeft);
    return { killed, armoured };
  }

  /** Drops supplies each time the juggernaut loses another fifth. */
  protected supplyFight(left: number) {
    while (this.caches < 4 && left <= 1 - (this.caches + 1) * 0.2) {
      this.caches += 1;
      const kinds: PickupKind["kind"][] = [
        "ammo",
        "armour",
        "armour",
        "grenade",
      ];
      // Health comes with every second cache.
      if (this.caches % 2 === 0) kinds.push("health");
      for (const kind of kinds) {
        // Spare ammo is unlimited in a timed session.
        if (kind === "ammo" && this.settings.mode === "timed") continue;
        this.pickups.drop(this.nearbySpot(), kind);
      }
      this.announce("SUPPLY DROP", "Ammo, armour and grenades are nearby.");
      this.sound.pickup();
    }
  }

  /** A reachable spot a few steps from the player. */
  private nearbySpot() {
    const { position } = this.player;
    let spot = position;
    for (let attempt = 0; attempt < 12; attempt++) {
      const point = this.nav.randomPointNear(position, 4);
      if (!point || point.distanceTo(position) < 1.5) continue;
      if (!this.nav.isClear(position, point)) continue;
      spot = point;
      break;
    }
    const at = spot.clone();
    at.y = this.nav.groundAt(at.x, at.z, position.y) + 0.4;
    return at;
  }

  protected mark(kind: HudState["hitMarker"]["kind"]) {
    this.hud.hitMarker = { id: this.hud.hitMarker.id + 1, kind };
  }

  /** `direct` damage, such as a fall, goes straight past armour. */
  protected hurt(damage: number, from?: THREE.Vector3, direct = false) {
    if (this.hud.phase !== "live" || this.cheats.godMode) return;
    // Nothing can spoil the win.
    const { rules, breather } = this.director;
    if (rules.sector === SUIT_SECTOR && breather > 0) return;
    // The suit turns most of it away.
    if (this.juggernaut) damage *= 0.2;
    const soaked = direct ? 0 : Math.min(this.armour, damage);
    this.armour -= soaked;
    this.hud.armour = Math.ceil(this.armour);
    this.health = Math.max(0, this.health - (damage - soaked));
    this.hud.health = Math.ceil(this.health);
    this.hud.damage = {
      id: this.hud.damage.id + 1,
      angle: from ? this.bearing(from) : Math.PI,
    };
    this.sound.hurt();
  }

  /** Radians clockwise from straight ahead to a point. */
  protected bearing(point: THREE.Vector3) {
    const dx = point.x - this.player.position.x;
    const dz = point.z - this.player.position.z;
    const sin = Math.sin(this.player.yaw);
    const cos = Math.cos(this.player.yaw);
    return Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos);
  }

  protected heal(amount: number) {
    // A kill landed on the same frame as a fatal hit does not revive.
    if (this.health <= 0) return;
    this.health = Math.min(100, this.health + amount);
    this.hud.health = Math.ceil(this.health);
  }

  protected lookDirection() {
    return new THREE.Vector3(0, 0, -1).applyEuler(
      new THREE.Euler(this.player.pitch, this.player.yaw, 0, "YXZ"),
    );
  }

  /** Gives the level and gravity the look and feel of the current sector. */
  protected applyTheme() {
    const theme = themeFor(this.director.rules.sector);
    this.level.setTheme(theme);
    this.scene.background = this.level.sky;
    this.player.gravity = theme.gravity;
  }

  protected stopDance() {
    if (this.dance === 0) return;
    this.dance = 0;
    boostLamps(this.level.group, this.settings.glow);
  }

  protected emit() {
    this.onHud({ ...this.hud });
  }
}
