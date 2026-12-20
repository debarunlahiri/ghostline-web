import * as THREE from "three";
import {
  damageAt,
  LOADOUT,
  loadoutFor,
  WEAPONS,
  type WeaponId,
} from "./arsenal";
import { Sound } from "./audio";
import { Ballistics, type Shot } from "./ballistics";
import { Bot, hasLineOfSight, type BotAction, type BotWorld } from "./bots";
import {
  DEFAULT_SETTINGS,
  DURATIONS,
  INITIAL_HUD,
  QUALITY,
  HEALTH_PER_KILL,
  type HitZone,
  type HudState,
  type Mode,
  type Settings,
} from "./config";
import { Animator, IDLE_INPUT, type Motion } from "./animator";
import { Director, Pickups, type PickupKind } from "./director";
import { Effects } from "./effects";
import { BLAST_RADIUS, Grenades } from "./grenades";
import { buildArena, buildDistrict, GATE_Z, type Level } from "./level";
import { NavGrid } from "./nav";
import { Player } from "./player";
import { Rig } from "./rig";
import { MELEE_SECONDS, TOSS_SECONDS, Weapon } from "./weapon";

const HIP_FOV = 74;
/** The most pixels drawn per frame, however large the screen. */
const MAX_PIXELS = 2560 * 1440;
/** Lowest and highest share of the screen's own resolution in auto quality. */
const MIN_SCALE = 0.5;
const MAX_SCALE = 1.25;
/** Time to raise a freshly selected weapon. */
const DRAW_SECONDS = 0.4;
/** A click this soon before the gun is ready still fires. */
const TRIGGER_BUFFER = 0.15;
/** Time to bring the gun back up after sprinting. */
const SPRINT_OUT_SECONDS = 0.12;
const fullMags = () =>
  Object.fromEntries(LOADOUT.map((id) => [id, WEAPONS[id].mag])) as Record<
    WeaponId,
    number
  >;
/** Spare magazines carried in free roam. */
const RESERVE_MAGS = 5;
const fullReserves = () =>
  Object.fromEntries(
    LOADOUT.map((id) => [
      id,
      WEAPONS[id].mag * (WEAPONS[id].reserveMags ?? RESERVE_MAGS),
    ]),
  ) as Record<WeaponId, number>;
const MAX_GRENADES = 4;
const MELEE_REACH = 2.4;
/** Your own legs show only when looking at least this far down, in radians. */
const LEGS_PITCH = -0.55;
/** And only once a vault, jump or roll has been over for this long. */
const LEGS_SETTLE = 0.3;
/** How far from the player enemies drop in, and the least a cramped map allows. */
const SPAWN_CLEARANCE = 16;
const MIN_SPAWN_CLEARANCE = 10;
/** An enemy this far off that has not seen the player for this long is replaced. */
const LOST_SECONDS = 8;
const LOST_RANGE = 18;
/** Quiet time at the start of free roam. */
const OPENING_SECONDS = 2.5;
const RADIANS_PER_PIXEL = 0.0022;
const BLOCKED_KEYS = new Set([
  "Space",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyC",
  "KeyQ",
  "KeyE",
  "KeyX",
  "KeyR",
  "KeyF",
  "KeyY",
  "KeyV",
  "KeyG",
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
]);

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(HIP_FOV, 1, 0.05, 160);
  private readonly levels: Partial<
    Record<Mode, { level: Level; nav: NavGrid }>
  > = {};
  private level!: Level;
  private nav!: NavGrid;
  private readonly pickups: Pickups;
  private readonly grenades: Grenades;
  /** The player's own legs, seen when looking down. */
  private readonly legs: Rig;
  private readonly legsAnimator: Animator;
  private legsWait = 0;
  private director = new Director(DEFAULT_SETTINGS.difficulty);
  private reserves = fullReserves();
  private meleeTime = 0;
  private meleeLanded = false;
  private tossTime = 0;
  private thrown = false;
  private quiet = 0;
  private readonly player = new Player();
  private readonly weapon: Weapon;
  private readonly effects: Effects;
  private readonly sound = new Sound();
  private readonly ballistics: Ballistics;
  private readonly observer: ResizeObserver;
  private readonly abort = new AbortController();

  private settings: Settings = { ...DEFAULT_SETTINGS };
  private hud: HudState = { ...INITIAL_HUD };
  private bots: Bot[] = [];
  private keys = new Set<string>();
  private frame = 0;
  /** Resolution chosen by auto quality, and the frames it is judged on. */
  private autoScale = 1;
  private frameTime = 0;
  private frameCount = 0;
  private smoothWindows = 0;
  private lastTime = 0;
  private hudTimer = 0;
  private firing = false;
  private aiming = false;
  private fireCooldown = 0;
  private reloadTime = 0;
  private equipped: WeaponId = "rifle";
  private previous: WeaponId = "pistol";
  private magazines = fullMags();
  private drawTime = 0;
  private triggerBuffer = 0;
  /** How far a rotary gun's barrels are up to speed, 0 to 1. */
  private spin = 0;
  private lastWheel = 0;
  private sprintOut = 0;
  private respawnTimer = 0;
  /** Extra spread built up by sustained fire. */
  private bloom = 0;
  /** Aim offset from recoil, on top of where the mouse points. */
  private recoilPitch = 0;
  private recoilYaw = 0;
  private burstShots = 0;
  private sinceShot = 1;
  private punch = 0;
  private health = 100;

  constructor(
    private readonly container: HTMLElement,
    private readonly onHud: (hud: HudState) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      // Smoothed edges cost too much on machines with few cores.
      antialias: (navigator.hardwareConcurrency || 8) > 4,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);

    this.camera.rotation.order = "YXZ";
    this.loadLevel(this.settings.mode);
    this.player.reset(this.level.start);
    const cloth = new THREE.MeshLambertMaterial({ color: 0x343a2c });
    const armour = new THREE.MeshLambertMaterial({ color: 0x23252c });
    this.legs = new Rig({ cloth, armour, trim: armour }, null, true);
    this.legsAnimator = new Animator(this.legs);
    this.scene.add(this.legs.root);
    this.pickups = new Pickups(this.scene);
    this.grenades = new Grenades(this.scene);
    this.effects = new Effects(this.scene);
    this.ballistics = new Ballistics(this.effects);

    this.weapon = new Weapon(this.renderer);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
    this.bindInput();
    this.frame = requestAnimationFrame(this.tick);
  }

  updateSettings(settings: Settings) {
    // A settings object from an older version may lack newer fields.
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    if (!DURATIONS.some((duration) => duration === this.settings.duration)) {
      this.settings.duration = DEFAULT_SETTINGS.duration;
    }
    this.sound.setVolume(settings.volume);
    if (!(this.settings.quality in QUALITY)) this.settings.quality = "auto";
    this.resize();
    // The menu shows the map that is about to be played.
    if (this.hud.phase === "menu") {
      this.loadLevel(this.settings.mode);
      this.player.reset(this.level.start);
    }
  }

  /** Begins a fresh round. */
  start() {
    this.sound.unlock();
    this.resetRound();
    // The training bay waits in its corridor; free roam starts at once.
    this.hud.phase = this.settings.mode === "timed" ? "warmup" : "live";
    if (this.hud.phase === "live") {
      this.quiet = OPENING_SECONDS;
      this.announce("SECTOR 1", this.director.rules.headline);
    }
    this.hud.paused = document.pointerLockElement !== this.renderer.domElement;
    this.emit();
    this.lock();
  }

  resume() {
    if (this.hud.phase !== "warmup" && this.hud.phase !== "live") return;
    this.sound.unlock();
    this.lock();
  }

  quit() {
    this.resetRound();
    this.hud.phase = "menu";
    this.hud.paused = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emit();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.observer.disconnect();
    if (document.pointerLockElement === this.renderer.domElement)
      document.exitPointerLock();
    this.clearBots();
    this.effects.clear();
    this.pickups.dispose();
    this.grenades.dispose();
    // Levels that are not on screen still need freeing.
    for (const entry of Object.values(this.levels)) {
      if (entry && entry.level !== this.level)
        this.scene.add(entry.level.group);
    }
    for (const scene of [this.scene, this.weapon.scene]) {
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        for (const material of [object.material].flat()) {
          (material as THREE.MeshBasicMaterial).map?.dispose();
          material.dispose();
        }
      });
    }
    this.sound.dispose();
    this.weapon.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /** Swaps in the map for a mode, building it the first time. */
  private loadLevel(mode: Mode) {
    let entry = this.levels[mode];
    if (!entry) {
      const level = mode === "timed" ? buildArena() : buildDistrict();
      entry = this.levels[mode] = {
        level,
        nav: new NavGrid(level.solids, level.bounds),
      };
    }
    if (entry.level === this.level) return;
    this.level?.group.removeFromParent();
    this.level = entry.level;
    this.nav = entry.nav;
    this.scene.add(this.level.group);
    this.scene.background = new THREE.Color(this.level.sky);
  }

  private resetRound() {
    this.clearBots();
    this.loadLevel(this.settings.mode);
    this.pickups.clear();
    this.grenades.clear();
    this.director = new Director(this.settings.difficulty);
    this.reserves = fullReserves();
    this.meleeTime = 0;
    this.tossTime = 0;
    this.quiet = 0;
    this.weapon.reset();
    this.effects.clear();
    this.ballistics.clear();
    this.player.reset(this.level.start);
    this.keys.clear();
    this.firing = false;
    this.aiming = false;
    this.fireCooldown = 0;
    this.reloadTime = 0;
    this.equipped = "rifle";
    this.previous = "pistol";
    this.magazines = fullMags();
    this.drawTime = 0;
    this.triggerBuffer = 0;
    this.spin = 0;
    this.sprintOut = 0;
    this.weapon.equip("rifle");
    this.respawnTimer = 0;
    this.bloom = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.burstShots = 0;
    this.sinceShot = 1;
    this.punch = 0;
    this.health = 100;
    const { duration, mode } = this.settings;
    this.hud = {
      ...INITIAL_HUD,
      mode,
      duration,
      timeLeft: duration,
      quota: this.director.rules.quota,
    };
    // The training bay has targets waiting; in free roam they drop in.
    if (mode === "timed") this.fill();
  }

  private lock() {
    const canvas = this.renderer.domElement;
    if (document.pointerLockElement === canvas) return;
    // Chrome returns a promise and refuses a re-lock right after Esc; other
    // browsers return nothing. A failed lock just leaves the game paused.
    const request = canvas.requestPointerLock.bind(canvas) as (options?: {
      unadjustedMovement: boolean;
    }) => Promise<void> | undefined;
    request({ unadjustedMovement: true })?.catch((error: Error) => {
      if (error.name === "NotSupportedError") request()?.catch(() => {});
    });
  }

  private bindInput() {
    const { signal } = this.abort;
    const canvas = this.renderer.domElement;
    const locked = () => document.pointerLockElement === canvas;
    const inRound = () =>
      this.hud.phase === "warmup" || this.hud.phase === "live";

    document.addEventListener(
      "pointerlockchange",
      () => {
        this.keys.clear();
        this.firing = false;
        this.aiming = false;
        if (inRound()) {
          this.hud.paused = !locked();
          this.emit();
        }
      },
      { signal },
    );

    window.addEventListener(
      "keydown",
      (event) => {
        if (this.hud.phase === "menu") return;
        const gameKey =
          BLOCKED_KEYS.has(event.code) || (locked() && event.ctrlKey);
        if (gameKey && !event.metaKey) event.preventDefault();
        if (event.repeat) return;
        if (event.code === "KeyY") return this.start();
        if (event.code === "KeyF" && this.hud.paused) return this.resume();
        if (!locked()) return;
        this.keys.add(event.code);
        if (event.code === "Space") this.player.queueJump();
        if (event.code === "KeyR") this.reload();
        if (event.code === "KeyV") this.melee();
        if (event.code === "KeyG") this.toss();
        if (event.code === "KeyC") this.player.pressCrouch();
        if (event.code === "ShiftLeft" || event.code === "ShiftRight")
          this.player.pressSprint();
        if (event.code === "KeyX") this.equip(this.previous);
        const slot = LOADOUT[Number(event.code.replace("Digit", "")) - 1];
        if (slot) this.equip(slot);
      },
      { signal },
    );
    window.addEventListener("keyup", (event) => this.keys.delete(event.code), {
      signal,
    });

    window.addEventListener(
      "mousemove",
      (event) => {
        if (!locked()) return;
        // Ctrl-click on macOS can swallow the mouseup, so trust the button state.
        if (this.firing && (event.buttons & 1) === 0) this.firing = false;
        const zoom = Math.min(
          1,
          Math.tan((this.camera.fov * Math.PI) / 360) /
            Math.tan((this.fitFov(HIP_FOV) * Math.PI) / 360),
        );
        this.player.look(
          event.movementX,
          event.movementY,
          RADIANS_PER_PIXEL * this.settings.sensitivity * zoom,
        );
        this.weapon.sway(event.movementX, event.movementY);
      },
      { signal },
    );
    window.addEventListener(
      "mousedown",
      (event) => {
        if (!locked()) return;
        // While Ctrl is held, macOS can report a left click as a right click.
        const left =
          event.button === 0 ||
          (event.button === 2 && event.ctrlKey && (event.buttons & 2) === 0);
        if (left) {
          this.firing = true;
          this.triggerBuffer = TRIGGER_BUFFER;
          if (this.magazines[this.equipped] === 0) this.sound.empty();
        } else if (event.button === 2) this.aiming = true;
      },
      { signal },
    );
    window.addEventListener(
      "mouseup",
      (event) => {
        if ((event.buttons & 1) === 0) this.firing = false;
        if (event.button === 2) this.aiming = false;
      },
      { signal },
    );
    window.addEventListener(
      "wheel",
      (event) => {
        // Trackpads send many small events, so limit how fast this cycles.
        if (
          !locked() ||
          event.deltaY === 0 ||
          event.timeStamp - this.lastWheel < 180
        )
          return;
        this.lastWheel = event.timeStamp;
        const step = event.deltaY > 0 ? 1 : -1;
        const owned = loadoutFor(this.director.rules.sector);
        const index =
          (owned.indexOf(this.equipped) + step + owned.length) % owned.length;
        this.equip(owned[index]);
      },
      { signal, passive: true },
    );
    // Ctrl+W closes the tab on Windows and Linux and pages cannot block it,
    // so ask before leaving in the middle of a round.
    window.addEventListener(
      "beforeunload",
      (event) => {
        if (inRound()) event.preventDefault();
      },
      { signal },
    );
    canvas.addEventListener("contextmenu", (event) => event.preventDefault(), {
      signal,
    });
  }

  /** Widens a vertical field of view on narrow screens, so the sides are not lost. */
  private fitFov(fov: number) {
    const narrow = Math.max(1, 1.6 / this.camera.aspect);
    return Math.min(
      100,
      (Math.atan(Math.tan((fov * Math.PI) / 360) * narrow) * 360) / Math.PI,
    );
  }

  private resize() {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    const device = window.devicePixelRatio || 1;
    const { quality } = this.settings;
    const wanted =
      quality === "low"
        ? 0.65
        : quality === "high"
          ? Math.min(device, 1.75)
          : Math.min(device, this.autoScale);
    this.renderer.setPixelRatio(
      Math.min(wanted, Math.sqrt(MAX_PIXELS / (width * height))),
    );
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.weapon.resize(width / height);
  }

  private readonly tick = (time: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = (time - (this.lastTime || time)) / 1000;
    this.lastTime = time;

    const active =
      !this.hud.paused &&
      (this.hud.phase === "warmup" || this.hud.phase === "live");
    if (active) {
      // A slow machine takes two steps a frame, so the game does not crawl.
      const total = Math.min(elapsed, 0.1);
      const steps = Math.ceil(total / 0.05);
      for (let i = 0; i < steps; i++) this.update(total / steps);
      this.adaptResolution(elapsed);
    }
    this.render();
  };

  /** Lowers the resolution while frames are slow, and restores it slowly. */
  private adaptResolution(elapsed: number) {
    // A long gap is a hidden tab or a stall, not the usual cost of a frame.
    if (this.settings.quality !== "auto" || elapsed > 0.25) return;
    this.frameTime += elapsed;
    this.frameCount += 1;
    if (this.frameTime < 1) return;
    const average = this.frameTime / this.frameCount;
    this.frameTime = 0;
    this.frameCount = 0;

    const before = this.autoScale;
    if (average > 1 / 50) {
      this.autoScale = Math.max(
        MIN_SCALE,
        Math.min(before, window.devicePixelRatio || 1) - 0.15,
      );
      // Wait longer before trying a higher resolution again.
      this.smoothWindows = -10;
    } else if (average < 1 / 57 && ++this.smoothWindows >= 4) {
      this.autoScale = Math.min(MAX_SCALE, before + 0.1);
      this.smoothWindows = 0;
    }
    if (this.autoScale !== before) this.resize();
  }

  private update(dt: number) {
    const { step, landing, slid, parkour, fallDamage } = this.player.update(
      dt,
      this.keys,
      this.level.solids,
      WEAPONS[this.equipped].mobility *
        (this.hud.ads && WEAPONS[this.equipped].scope ? 0.5 : 1),
      !this.firing &&
        !this.aiming &&
        this.triggerBuffer <= 0 &&
        this.tossTime === 0,
    );
    if (parkour) this.sound.whoosh();
    if (fallDamage > 0) this.hurt(fallDamage);
    this.sprintOut = this.player.sprinting
      ? SPRINT_OUT_SECONDS
      : Math.max(0, this.sprintOut - dt);
    if (step) this.sound.footstep();
    if (slid) this.sound.slide();
    if (landing > 0) this.sound.land(landing);

    if (this.hud.phase === "warmup" && this.player.position.z < GATE_Z) {
      this.hud.phase = "live";
      this.sound.start();
      this.emit();
    }

    this.updateActions(dt);
    this.updateWeapon(dt);
    this.updateBots(dt);
    this.ballistics.update(
      dt,
      this.level.solids,
      this.bots,
      (bot, zone, distance, shot, from) =>
        this.registerHit(bot, zone, distance, shot, from),
    );
    this.grenades.update(dt, this.level.solids, (at, friendly) =>
      this.explode(at, friendly),
    );
    this.pickups.update(dt, this.player.position, (kind) => this.collect(kind));
    this.effects.update(dt, this.level.solids);
    this.updateSector(dt);
    this.updateLegs(dt);

    if (this.hud.phase === "live") {
      this.hud.elapsed += dt;
      if (this.settings.mode === "timed")
        this.hud.timeLeft = Math.max(0, this.hud.timeLeft - dt);
      if (this.hud.timeLeft === 0 || this.hud.health === 0) this.finish();
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 1 / 30) {
      this.hudTimer = 0;
      this.emit();
    }
  }

  private equip(id: WeaponId) {
    if (
      id === this.equipped ||
      !loadoutFor(this.director.rules.sector).includes(id)
    )
      return;
    this.previous = this.equipped;
    this.equipped = id;
    this.drawTime = DRAW_SECONDS;
    this.reloadTime = 0;
    this.fireCooldown = 0;
    this.triggerBuffer = 0;
    this.spin = 0;
    this.burstShots = 0;
    this.bloom = 0;
    // A held trigger should not fire the new weapon the moment it is raised.
    this.firing = false;
    this.weapon.equip(id);
    this.emit();
  }

  private updateWeapon(dt: number) {
    const spec = WEAPONS[this.equipped];
    this.fireCooldown -= dt;
    this.drawTime = Math.max(0, this.drawTime - dt);
    this.triggerBuffer -= dt;
    this.sinceShot += dt;
    this.bloom = THREE.MathUtils.damp(this.bloom, 0, 6, dt);
    this.punch = THREE.MathUtils.damp(this.punch, 0, 14, dt);
    if (this.sinceShot > Math.max(0.35, spec.interval * 1.5))
      this.burstShots = 0;

    // The sights settle back once the trigger stops cycling.
    if (this.sinceShot > 0.14) {
      this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 8, dt);
      this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 8, dt);
    }

    const handsFull =
      this.player.traversal !== null || this.meleeTime > 0 || this.tossTime > 0;
    const buffered = this.triggerBuffer > 0 && !spec.spinUp;
    const wantsShot = !handsFull && (buffered || (spec.auto && this.firing));
    // A rotary gun has to be turning first; aiming keeps it turning, ready.
    if (spec.spinUp) {
      const turning =
        (this.firing || this.aiming) &&
        !handsFull &&
        this.reloadTime === 0 &&
        this.drawTime === 0;
      if (turning && this.spin === 0) this.sound.spinUp();
      this.spin = THREE.MathUtils.clamp(
        this.spin + (turning ? dt / spec.spinUp : -dt / (spec.spinUp * 1.5)),
        0,
        1,
      );
    }
    const ready = !spec.spinUp || this.spin === 1;
    // Shells go in one at a time, so a shot can interrupt the reload.
    if (spec.perShell && wantsShot && this.magazines[spec.id] > 0)
      this.reloadTime = 0;

    if (this.reloadTime > 0) {
      this.reloadTime -= dt;
      if (this.reloadTime <= 0) {
        this.reloadTime = 0;
        const room = spec.mag - this.magazines[spec.id];
        let rounds = spec.perShell ? Math.min(1, room) : room;
        if (this.settings.mode === "freeroam") {
          rounds = Math.min(rounds, this.reserves[spec.id]);
          this.reserves[spec.id] -= rounds;
        }
        this.magazines[spec.id] += rounds;
        if (spec.perShell && this.magazines[spec.id] < spec.mag) this.reload();
      }
    } else if (
      wantsShot &&
      this.drawTime === 0 &&
      this.sprintOut === 0 &&
      this.fireCooldown <= 0
    ) {
      if (this.magazines[spec.id] === 0) this.reload();
      else if (ready) this.shoot();
    }
    // Carry at most one frame of debt so the fire rate does not depend on fps.
    this.fireCooldown = Math.max(this.fireCooldown, -dt);

    const ads =
      this.aiming && !handsFull && this.reloadTime === 0 && this.drawTime === 0;
    this.hud.ads = ads;
    this.hud.reloading = this.reloadTime > 0;
    this.hud.weapon = spec.id;
    this.hud.ammo = this.magazines[spec.id];
    this.hud.mag = spec.mag;
    this.hud.reserve =
      this.settings.mode === "freeroam" ? this.reserves[spec.id] : -1;
    this.hud.spread = 4 + (this.spread() + spec.pelletSpread) * 700;
    // Never exactly 0 while reloading, or each new shell would look like the end.
    const reload =
      this.reloadTime > 0
        ? Math.max(0.001, 1 - this.reloadTime / spec.reload)
        : 0;
    const draw = 1 - this.drawTime / DRAW_SECONDS;
    const tilt = this.player.sliding ? 0.25 : -this.player.lean * 0.12;
    const { speed, grounded, dip, sprinting, traversal, progress, wall } =
      this.player;
    this.weapon.parkour(dt, traversal, progress, wall);
    this.weapon.spin(dt, this.spin);
    this.weapon.ammo(
      this.magazines[spec.id],
      spec.mag,
      this.reloadTime > 0 && !spec.perShell,
    );
    this.weapon.update(
      dt,
      speed,
      grounded,
      ads,
      reload,
      draw,
      dip,
      tilt,
      sprinting,
    );
  }

  /** Bullet cone half-angle in radians. */
  private spread() {
    const spec = WEAPONS[this.equipped];
    // Slow movement keeps a gun accurate; running does not.
    // Sliding is far steadier than running at the same speed.
    const movement =
      Math.max(0, this.player.speed - 1.7) *
      spec.moveSpread *
      (this.player.sliding ? 0.35 : 1);
    const air = this.player.grounded ? 0 : 0.07;
    const stance = this.player.crouching ? 0.65 : 1;
    const settled = !spec.scope || Math.abs(this.camera.fov - spec.adsFov) < 3;
    const aim = this.hud.ads && settled ? spec.adsSpread : 1;
    return (spec.spread * aim + movement + air + this.bloom) * stance;
  }

  private reload() {
    const spec = WEAPONS[this.equipped];
    if (this.reloadTime > 0 || this.magazines[spec.id] === spec.mag) return;
    if (this.settings.mode === "freeroam" && this.reserves[spec.id] === 0)
      return;
    this.reloadTime = spec.reload;
    if (spec.perShell) this.sound.shell();
    else this.sound.reload(spec.reload);
  }

  private shoot() {
    const spec = WEAPONS[this.equipped];
    this.fireCooldown += spec.interval;
    this.triggerBuffer = 0;
    this.sinceShot = 0;
    this.magazines[spec.id] -= 1;
    if (this.hud.phase === "live") this.hud.shots += 1;

    const origin = this.player.eye;
    const aim = new THREE.Euler(
      this.player.pitch + this.recoilPitch,
      this.player.yaw + this.recoilYaw,
      0,
      "YXZ",
    );
    const local = (x: number, y: number, z: number) =>
      new THREE.Vector3(x, y, z).applyEuler(aim);
    const muzzle = local(
      this.hud.ads ? 0 : 0.14,
      this.hud.ads ? -0.09 : -0.13,
      -0.7,
    ).add(origin);

    const wander = (cone: number) =>
      new THREE.Vector3()
        .randomDirection()
        .multiplyScalar(cone * Math.random());
    const centre = local(0, 0, -1).add(wander(this.spread())).normalize();
    const shot: Shot = { weapon: spec, hit: false, head: false };
    for (let i = 0; i < spec.pellets; i++) {
      const direction = centre
        .clone()
        .add(wander(spec.pelletSpread))
        .normalize();
      this.ballistics.fire(origin, direction, muzzle, shot);
    }

    // Brass leaves to the right and keeps the player's momentum.
    const ejection = local(1.4 + Math.random(), 1 + Math.random(), 0.2).add(
      this.player.velocity,
    );
    this.effects.casing(local(0.16, -0.12, -0.4).add(origin), ejection, () =>
      this.sound.casing(),
    );
    if (this.burstShots > 5 || spec.pellets > 1 || spec.scope) {
      this.effects.puff(muzzle, new THREE.Vector3(0, 0.4, 0), 0.08);
    }

    this.weapon.fire();
    this.sound.shot(spec.id);
    this.kickRecoil();
    this.emit();
  }

  private kickRecoil() {
    const spec = WEAPONS[this.equipped];
    const [climb, drift] = spec.recoil(this.burstShots++);
    const control =
      (this.hud.ads ? 0.75 : 1) * (this.player.crouching ? 0.8 : 1);
    this.recoilPitch = Math.min(0.2, this.recoilPitch + climb * control);
    this.recoilYaw += (drift + (Math.random() - 0.5) * 0.0024) * control;
    this.punch += (Math.random() - 0.5) * (0.008 + climb * 0.5);
    this.bloom = Math.min(spec.maxBloom, this.bloom + spec.bloom);
  }

  /** Scoring counts each trigger pull once, however many pellets land. */
  private registerHit(
    bot: Bot,
    zone: HitZone,
    distance: number,
    shot: Shot,
    from: THREE.Vector3,
  ) {
    const live = this.hud.phase === "live";
    const head = zone === "head";
    const firstHit = !shot.hit;
    const firstHead = head && !shot.head;
    shot.hit = true;
    if (head) shot.head = true;
    const killed = bot.hit(damageAt(shot.weapon, zone, distance), zone, from);

    if (live) {
      if (firstHit) {
        this.hud.hits += 1;
        this.hud.score += 10;
      }
      if (firstHead) {
        this.hud.headshots += 1;
        this.hud.score += 15;
      }
    }
    if (killed)
      this.registerKill(bot, shot.head ? [["HEADSHOT", 50]] : [], distance);

    if (firstHit || firstHead || killed) {
      this.mark(killed ? "kill" : shot.head ? "head" : "hit");
      if (firstHead) this.sound.headshot();
      else if (firstHit) this.sound.hit();
    }
  }

  private mark(kind: HudState["hitMarker"]["kind"]) {
    this.hud.hitMarker = { id: this.hud.hitMarker.id + 1, kind };
  }

  /** Scores a kill, with bonuses for how it was done, and drops supplies. */
  private registerKill(
    bot: Bot,
    bonuses: [string, number][],
    distance: number,
  ) {
    this.sound.kill();
    this.dropSupplies(bot);
    if (this.hud.phase !== "live") return;
    this.heal(HEALTH_PER_KILL);

    const { player } = this;
    if (player.wall !== 0) bonuses.push(["WALL RUN", 75]);
    else if (player.sliding) bonuses.push(["SLIDING", 50]);
    else if (player.traversal)
      bonuses.push([player.traversal.toUpperCase(), 75]);
    else if (!player.grounded) bonuses.push(["AIRBORNE", 50]);
    if (distance > 30) bonuses.push(["LONG SHOT", 50]);

    const bonus = bonuses.reduce((sum, [, points]) => sum + points, 0);
    const clearing = this.director.breather > 0;
    const score = this.director.kill(bot.type.score, bonus);
    this.hud.kills += 1;
    this.hud.score += score;
    const combo = this.director.combo > 1 ? ` x${this.director.combo}` : "";
    const names = [
      bot.type.name.toUpperCase(),
      ...bonuses.map(([name]) => name),
    ].join(" · ");
    this.hud.feed = {
      id: this.hud.feed.id + 1,
      text: `${names}  +${score}${combo}`,
    };

    if (!clearing && this.director.breather > 0) {
      this.announce("SECTOR CLEAR", "Resupplied. Get ready.");
      this.resupply();
    }
  }

  private dropSupplies(bot: Bot) {
    const roll = Math.random();
    const kind =
      this.health < 60 && roll < 0.35
        ? "health"
        : roll < 0.55
          ? "ammo"
          : roll < 0.65
            ? "grenade"
            : null;
    if (!kind) return;
    const at = bot.position.clone();
    at.y = this.nav.groundAt(at.x, at.z, at.y) + 0.4;
    this.pickups.drop(at, kind);
  }

  private collect(kind: PickupKind["kind"]) {
    if (kind === "health") {
      if (this.health >= 100) return false;
      this.health = Math.min(100, this.health + 35);
      this.hud.health = Math.ceil(this.health);
    } else if (kind === "grenade") {
      if (this.hud.grenades >= MAX_GRENADES) return false;
      this.hud.grenades += 1;
    } else {
      const full = fullReserves();
      if (
        this.settings.mode !== "freeroam" ||
        LOADOUT.every((id) => this.reserves[id] >= full[id])
      )
        return false;
      for (const id of LOADOUT)
        this.reserves[id] = Math.min(
          full[id],
          this.reserves[id] + Math.min(WEAPONS[id].mag, 50),
        );
    }
    this.sound.pickup();
    return true;
  }

  private resupply() {
    this.health = 100;
    this.hud.health = 100;
    this.reserves = fullReserves();
    this.hud.grenades = Math.min(MAX_GRENADES, this.hud.grenades + 2);
  }

  private announce(title: string, detail: string) {
    this.hud.announce = { id: this.hud.announce.id + 1, title, detail };
  }

  private updateSector(dt: number) {
    if (this.hud.phase !== "live") return;
    if (this.director.update(dt)) {
      const { sector, headline } = this.director.rules;
      const unlocked = loadoutFor(sector).filter(
        (id) => WEAPONS[id].sector === sector,
      );
      const news = unlocked
        .map(
          (id) =>
            ` ${WEAPONS[id].short} unlocked: press ${LOADOUT.indexOf(id) + 1}.`,
        )
        .join("");
      this.announce(`SECTOR ${sector}`, headline + news);
      this.sound.start();
    }
    this.hud.sector = this.director.rules.sector;
    this.hud.sectorKills = this.director.sectorKills;
    this.hud.quota = this.director.rules.quota;
    this.hud.combo = this.director.combo;
  }

  private melee() {
    if (this.meleeTime > 0 || this.tossTime > 0 || this.player.traversal)
      return;
    this.meleeTime = MELEE_SECONDS;
    this.meleeLanded = false;
    this.reloadTime = 0;
    this.weapon.melee();
    this.sound.whoosh();
  }

  private toss() {
    if (
      this.meleeTime > 0 ||
      this.tossTime > 0 ||
      this.player.traversal ||
      this.hud.grenades === 0
    )
      return;
    this.hud.grenades -= 1;
    this.tossTime = TOSS_SECONDS;
    this.thrown = false;
    this.reloadTime = 0;
    this.weapon.toss();
    this.sound.whoosh();
  }

  /** Lands the melee blow and releases the grenade partway through their swings. */
  private updateActions(dt: number) {
    if (this.meleeTime > 0) {
      this.meleeTime = Math.max(0, this.meleeTime - dt);
      if (!this.meleeLanded && this.meleeTime < MELEE_SECONDS * 0.55) {
        this.meleeLanded = true;
        this.strike();
      }
    }
    if (this.tossTime > 0) {
      this.tossTime = Math.max(0, this.tossTime - dt);
      if (!this.thrown && this.tossTime < TOSS_SECONDS * 0.5) {
        this.thrown = true;
        const forward = this.lookDirection();
        const from = this.player.eye.addScaledVector(forward, 0.3);
        // Never start on the far side of a wall.
        if (this.level.solids.some((solid) => solid.containsPoint(from)))
          from.copy(this.player.eye);
        const velocity = forward
          .multiplyScalar(16)
          .add(new THREE.Vector3(0, 2.5, 0))
          .add(this.player.velocity);
        this.grenades.throw(from, velocity, true);
      }
    }
  }

  private lookDirection() {
    return new THREE.Vector3(0, 0, -1).applyEuler(
      new THREE.Euler(this.player.pitch, this.player.yaw, 0, "YXZ"),
    );
  }

  private strike() {
    const eye = this.player.eye;
    const forward = this.lookDirection();
    // Sliding and dropping attacks hit twice as hard.
    const momentum = this.player.sliding || !this.player.grounded;
    for (const bot of this.bots) {
      if (bot.dead) continue;
      const to = bot.chest.sub(eye);
      const distance = to.length();
      if (distance > MELEE_REACH || to.normalize().dot(forward) < 0.55)
        continue;
      if (!hasLineOfSight(eye, bot.chest, this.level.solids)) continue;
      const killed = bot.hit(momentum ? 180 : 75, "body", eye, 0.6);
      this.effects.impact(bot.chest, "bot");
      this.mark(killed ? "kill" : "hit");
      this.sound.hit();
      if (killed)
        this.registerKill(
          bot,
          [[momentum ? "DROP KICK" : "MELEE", momentum ? 100 : 50]],
          distance,
        );
      return;
    }
  }

  private explode(at: THREE.Vector3, friendly: boolean) {
    this.effects.explosion(at);
    this.sound.explosion(at.distanceTo(this.player.position));
    const above = at.clone();
    above.y += 0.3;
    const reaches = (target: THREE.Vector3) => {
      const distance = above.distanceTo(target);
      if (
        distance > BLAST_RADIUS ||
        !hasLineOfSight(above, target, this.level.solids)
      )
        return 0;
      return Math.min(1, 1.35 - distance / BLAST_RADIUS);
    };

    if (friendly) {
      for (const bot of this.bots) {
        const force = bot.dead ? 0 : reaches(bot.chest);
        if (force === 0) continue;
        const killed = bot.hit(190 * force, "body", at, 0.7);
        this.mark(killed ? "kill" : "hit");
        if (killed) this.registerKill(bot, [["GRENADE", 25]], 0);
      }
    }
    // Your own grenades hurt you too, though less.
    const force = reaches(this.player.eye);
    if (force > 0) this.hurt((friendly ? 45 : 65) * force, at);
  }

  private hurt(damage: number, from?: THREE.Vector3) {
    if (this.hud.phase !== "live") return;
    this.health = Math.max(0, this.health - damage);
    this.hud.health = Math.ceil(this.health);
    this.hud.damage = {
      id: this.hud.damage.id + 1,
      angle: from ? this.bearing(from) : Math.PI,
    };
    this.sound.hurt();
  }

  /** Radians clockwise from straight ahead to a point. */
  private bearing(point: THREE.Vector3) {
    const dx = point.x - this.player.position.x;
    const dz = point.z - this.player.position.z;
    const sin = Math.sin(this.player.yaw);
    const cos = Math.cos(this.player.yaw);
    return Math.atan2(dx * cos - dz * sin, -dx * sin - dz * cos);
  }

  private heal(amount: number) {
    // A kill landed on the same frame as a fatal hit does not revive.
    if (this.health <= 0) return;
    this.health = Math.min(100, this.health + amount);
    this.hud.health = Math.ceil(this.health);
  }

  private updateBots(dt: number) {
    const world: BotWorld = {
      eye: this.player.eye,
      playerFeet: this.player.position,
      playerSpeed: this.player.speed,
      rules: this.director.rules,
      solids: this.level.solids,
      combat: this.hud.phase === "live",
      nav: this.nav,
      bots: this.bots,
    };

    for (const bot of this.bots) this.perform(bot.update(dt, world), world.eye);

    // Anything that has lost the player is pulled out, so that a replacement
    // drops in nearby instead of the sector stalling on a straggler.
    this.bots = this.bots.filter((bot) => {
      const lost =
        this.hud.phase === "live" &&
        !bot.dead &&
        (bot.unseen > LOST_SECONDS * 2 ||
          (bot.unseen > LOST_SECONDS &&
            bot.position.distanceTo(this.player.position) > LOST_RANGE));
      if (bot.removable || lost) bot.dispose();
      return !bot.removable && !lost;
    });
    this.hud.threat = null;
    const threat = this.grenades.threat(this.player.position);
    if (threat) this.hud.threat = this.bearing(threat);

    this.quiet = Math.max(0, this.quiet - dt);
    const alive = this.bots.filter((bot) => !bot.dead).length;
    const { count, quota } = this.director.rules;
    // Never field more enemies than the sector still needs.
    const wanted = Math.min(
      count,
      QUALITY[this.settings.quality].maxBots,
      quota - this.director.sectorKills,
    );
    if (this.quiet === 0 && this.director.breather === 0 && alive < wanted) {
      this.respawnTimer += dt;
      if (this.respawnTimer > 0.6) {
        this.respawnTimer = 0;
        this.spawnBot();
      }
    }
  }

  /** Turns what a bot did this frame into effects and damage. */
  private perform({ shot, grenade }: BotAction, eye: THREE.Vector3) {
    if (grenade) this.grenades.throw(grenade.from, grenade.velocity, false);
    if (!shot) return;
    for (let i = 0; i < shot.pellets; i++) {
      const target = eye.clone();
      target.y -= 0.25;
      const miss = i >= shot.hits;
      const spread = miss ? 0.9 : shot.pellets > 1 ? 0.35 : 0;
      target.add(new THREE.Vector3().randomDirection().multiplyScalar(spread));
      this.effects.tracer(shot.muzzle, target, "enemy");
    }
    this.effects.muzzleFlash(shot.muzzle, eye);
    this.effects.puff(shot.muzzle, new THREE.Vector3(0, 0.3, 0), 0.25);
    this.sound.enemyShot(shot.distance, shot.sound);
    if (shot.hits > 0) this.hurt(shot.damage * shot.hits, shot.muzzle);
  }

  private fill() {
    const wanted = Math.min(
      this.director.rules.count,
      this.director.rules.quota,
    );
    for (let i = 0; i < wanted; i++) this.spawnBot();
  }

  private spawnBot() {
    const { position } = this.player;
    const forward = this.lookDirection();
    const { parkour } = this.director.rules;
    const open = this.level.spawns.filter(
      (spawn) =>
        // Until they can climb and drop, a rooftop would strand them.
        (parkour || spawn.y < 0.5) &&
        this.bots.every(
          (bot) => bot.dead || bot.position.distanceTo(spawn) > 3,
        ),
    );
    // Measured along the ground, so a roof overhead does not count as far off.
    const beyond = (clearance: number) =>
      open.filter(
        (spawn) =>
          Math.hypot(spawn.x - position.x, spawn.z - position.z) > clearance,
      );
    const roomy = beyond(SPAWN_CLEARANCE);
    const free = roomy.length > 0 ? roomy : beyond(MIN_SPAWN_CLEARANCE);
    if (free.length === 0) return;
    // In a large map, keep targets close enough that there is always a fight,
    // and mostly in front, so the drop-in can be seen.
    const near = free.filter((spawn) => spawn.distanceTo(position) < 34);
    const ahead = near.filter(
      (spawn) => spawn.clone().sub(position).normalize().dot(forward) > 0.4,
    );
    const choices =
      ahead.length > 0 && Math.random() < 0.6
        ? ahead
        : near.length > 0
          ? near
          : free;
    const spawn = choices[Math.floor(Math.random() * choices.length)];
    const type = this.director.pick(
      this.bots.filter((bot) => !bot.dead).map((bot) => bot.type.id),
    );
    const bot = new Bot(spawn, type, this.director.rules, this.level.solids);
    this.bots.push(bot);
    this.scene.add(bot.group);
    this.effects.puff(
      spawn.clone().setY(spawn.y + 0.2),
      new THREE.Vector3(0, 0.6, 0),
      0.5,
    );
  }

  private clearBots() {
    for (const bot of this.bots) bot.dispose();
    this.bots = [];
  }

  /** Poses the player's own legs to match what they are doing. */
  private updateLegs(dt: number) {
    const { player } = this;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const motion: Motion =
      player.traversal === "vault" || player.traversal === "climb"
        ? player.traversal
        : player.sliding
          ? "slide"
          : player.wall !== 0
            ? "wallrun"
            : player.grounded
              ? "move"
              : "air";
    this.legsAnimator.update(dt, {
      ...IDLE_INPUT,
      motion,
      // The rig faces +z and the camera -z, so its axes are turned half round.
      vx: -(player.velocity.x * cos - player.velocity.z * sin),
      vz: -player.velocity.x * sin - player.velocity.z * cos,
      vy: player.velocity.y,
      crouch: player.crouching ? 1 : 0,
      progress: player.progress,
      wall: player.wall,
    });
    // Sit the hips just behind the camera so only the legs come into view.
    const back = player.sliding ? 0.05 : 0.28;
    this.legs.root.position.set(
      player.position.x + sin * back,
      player.position.y,
      player.position.z + cos * back,
    );
    this.legs.root.rotation.y = player.yaw + Math.PI;
    // Mid-move the legs swing up across the view, so they are kept out of it.
    const moving =
      player.traversal !== null || player.wall !== 0 || !player.grounded;
    this.legsWait = moving ? LEGS_SETTLE : Math.max(0, this.legsWait - dt);
    this.legs.root.visible = this.legsWait === 0 && player.pitch < LEGS_PITCH;
  }

  private finish() {
    this.hud.phase = "over";
    this.hud.paused = false;
    this.firing = false;
    this.aiming = false;
    this.keys.clear();
    this.sound.end();
    if (document.pointerLockElement) document.exitPointerLock();
    this.emit();
  }

  private render() {
    this.camera.position.copy(this.player.cameraPosition);
    this.camera.rotation.set(
      this.player.pitch + this.recoilPitch,
      this.player.yaw + this.recoilYaw,
      this.player.roll + this.punch,
    );

    const spec = WEAPONS[this.equipped];
    const rush = this.player.sliding ? 10 : this.player.sprinting ? 6 : 0;
    const fov = this.fitFov(this.hud.ads ? spec.adsFov : HIP_FOV + rush);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, fov, 0.25);
      this.camera.updateProjectionMatrix();
    }

    this.legs.root.visible &&= this.hud.phase !== "menu";
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    // Looking through a scope replaces the gun with the HUD overlay.
    if (this.hud.phase === "menu" || (this.hud.ads && spec.scope)) return;
    this.renderer.clearDepth();
    this.renderer.render(this.weapon.scene, this.weapon.camera);
  }

  private emit() {
    this.onHud({ ...this.hud });
  }
}
