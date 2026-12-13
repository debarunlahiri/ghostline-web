import * as THREE from "three";
import { damageAt, LOADOUT, WEAPONS, type WeaponId } from "./arsenal";
import { Sound } from "./audio";
import { Ballistics, type Shot } from "./ballistics";
import { Bot } from "./bots";
import {
  DEFAULT_SETTINGS,
  DIFFICULTY,
  DURATIONS,
  INITIAL_HUD,
  REGEN_DELAY,
  REGEN_PER_SECOND,
  type HitZone,
  type HudState,
  type Settings,
} from "./config";
import { Effects } from "./effects";
import { buildLevel, GATE_Z, type Level } from "./level";
import { NavGrid } from "./nav";
import { Player } from "./player";
import { Weapon } from "./weapon";

const HIP_FOV = 74;
/** Time to raise a freshly selected weapon. */
const DRAW_SECONDS = 0.4;
/** A click this soon before the gun is ready still fires. */
const TRIGGER_BUFFER = 0.15;
/** Time to bring the gun back up after sprinting. */
const SPRINT_OUT_SECONDS = 0.12;
const fullMags = () =>
  Object.fromEntries(LOADOUT.map((id) => [id, WEAPONS[id].mag])) as Record<WeaponId, number>;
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
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
]);

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(HIP_FOV, 1, 0.05, 120);
  private readonly level: Level;
  private readonly nav: NavGrid;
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
  private sinceHurt = 0;

  constructor(
    private readonly container: HTMLElement,
    private readonly onHud: (hud: HudState) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x120a0c);
    this.camera.rotation.order = "YXZ";
    this.level = buildLevel(this.scene);
    this.nav = new NavGrid(this.level.solids);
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
  }

  /** Begins a fresh round in the start corridor. */
  start() {
    this.sound.unlock();
    this.resetRound();
    this.hud.phase = "warmup";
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
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.clearBots();
    this.effects.clear();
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

  private resetRound() {
    this.clearBots();
    this.effects.clear();
    this.ballistics.clear();
    this.player.reset();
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
    this.sinceHurt = 0;
    const { duration } = this.settings;
    this.hud = { ...INITIAL_HUD, duration, timeLeft: duration };
    while (this.bots.length < DIFFICULTY[this.settings.difficulty].bots) this.spawnBot();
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
    const inRound = () => this.hud.phase === "warmup" || this.hud.phase === "live";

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
        const gameKey = BLOCKED_KEYS.has(event.code) || (locked() && event.ctrlKey);
        if (gameKey && !event.metaKey) event.preventDefault();
        if (event.repeat) return;
        if (event.code === "KeyY") return this.start();
        if (event.code === "KeyF" && this.hud.paused) return this.resume();
        if (!locked()) return;
        this.keys.add(event.code);
        if (event.code === "Space") this.player.queueJump();
        if (event.code === "KeyR") this.reload();
        if (event.code === "KeyC") this.player.pressCrouch();
        if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.player.pressSprint();
        if (event.code === "KeyX") this.equip(this.previous);
        const slot = LOADOUT[Number(event.code.replace("Digit", "")) - 1];
        if (slot) this.equip(slot);
      },
      { signal },
    );
    window.addEventListener("keyup", (event) => this.keys.delete(event.code), { signal });

    window.addEventListener(
      "mousemove",
      (event) => {
        if (!locked()) return;
        // Ctrl-click on macOS can swallow the mouseup, so trust the button state.
        if (this.firing && (event.buttons & 1) === 0) this.firing = false;
        const zoom = Math.min(1, Math.tan((this.camera.fov * Math.PI) / 360) / Math.tan((HIP_FOV * Math.PI) / 360));
        this.player.look(event.movementX, event.movementY, RADIANS_PER_PIXEL * this.settings.sensitivity * zoom);
        this.weapon.sway(event.movementX, event.movementY);
      },
      { signal },
    );
    window.addEventListener(
      "mousedown",
      (event) => {
        if (!locked()) return;
        // While Ctrl is held, macOS can report a left click as a right click.
        const left = event.button === 0 || (event.button === 2 && event.ctrlKey && (event.buttons & 2) === 0);
        if (left) {
          this.firing = true;
          this.triggerBuffer = TRIGGER_BUFFER;
          if (this.magazines[this.equipped] === 0) this.sound.empty();
        }
        else if (event.button === 2) this.aiming = true;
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
        if (!locked() || event.deltaY === 0 || event.timeStamp - this.lastWheel < 180) return;
        this.lastWheel = event.timeStamp;
        const step = event.deltaY > 0 ? 1 : -1;
        const index = (LOADOUT.indexOf(this.equipped) + step + LOADOUT.length) % LOADOUT.length;
        this.equip(LOADOUT[index]);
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
    canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
  }

  private resize() {
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.weapon.resize(width / height);
  }

  private readonly tick = (time: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = Math.min((time - (this.lastTime || time)) / 1000, 0.05);
    this.lastTime = time;

    const active = !this.hud.paused && (this.hud.phase === "warmup" || this.hud.phase === "live");
    if (active) this.update(dt);
    this.render();
  };

  private update(dt: number) {
    const { step, landing, slid } = this.player.update(
      dt,
      this.keys,
      this.level.solids,
      WEAPONS[this.equipped].mobility * (this.hud.ads && WEAPONS[this.equipped].scope ? 0.5 : 1),
      !this.firing && !this.aiming && this.triggerBuffer <= 0,
    );
    this.sprintOut = this.player.sprinting ? SPRINT_OUT_SECONDS : Math.max(0, this.sprintOut - dt);
    if (step) this.sound.footstep();
    if (slid) this.sound.slide();
    if (landing > 0) this.sound.land(landing);

    if (this.hud.phase === "warmup" && this.player.position.z < GATE_Z) {
      this.hud.phase = "live";
      this.sound.start();
      this.emit();
    }

    this.updateWeapon(dt);
    this.updateBots(dt);
    this.ballistics.update(dt, this.level.solids, this.bots, (bot, zone, distance, shot) =>
      this.registerHit(bot, zone, distance, shot),
    );
    this.effects.update(dt, this.level.solids);
    this.regenerate(dt);

    if (this.hud.phase === "live") {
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
    if (id === this.equipped) return;
    this.previous = this.equipped;
    this.equipped = id;
    this.drawTime = DRAW_SECONDS;
    this.reloadTime = 0;
    this.fireCooldown = 0;
    this.triggerBuffer = 0;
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
    if (this.sinceShot > Math.max(0.35, spec.interval * 1.5)) this.burstShots = 0;

    // The sights settle back once the trigger stops cycling.
    if (this.sinceShot > 0.14) {
      this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 8, dt);
      this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 8, dt);
    }

    const wantsShot = this.triggerBuffer > 0 || (spec.auto && this.firing);
    // Shells go in one at a time, so a shot can interrupt the reload.
    if (spec.perShell && wantsShot && this.magazines[spec.id] > 0) this.reloadTime = 0;

    if (this.reloadTime > 0) {
      this.reloadTime -= dt;
      if (this.reloadTime <= 0) {
        this.reloadTime = 0;
        this.magazines[spec.id] = spec.perShell ? this.magazines[spec.id] + 1 : spec.mag;
        if (this.magazines[spec.id] < spec.mag) this.reload();
      }
    } else if (wantsShot && this.drawTime === 0 && this.sprintOut === 0 && this.fireCooldown <= 0) {
      if (this.magazines[spec.id] > 0) this.shoot();
      else this.reload();
    }
    // Carry at most one frame of debt so the fire rate does not depend on fps.
    this.fireCooldown = Math.max(this.fireCooldown, -dt);

    const ads = this.aiming && this.reloadTime === 0 && this.drawTime === 0;
    this.hud.ads = ads;
    this.hud.reloading = this.reloadTime > 0;
    this.hud.weapon = spec.id;
    this.hud.ammo = this.magazines[spec.id];
    this.hud.mag = spec.mag;
    this.hud.spread = 4 + (this.spread() + spec.pelletSpread) * 700;
    const reload = this.reloadTime > 0 ? 1 - this.reloadTime / spec.reload : 0;
    const draw = 1 - this.drawTime / DRAW_SECONDS;
    const tilt = this.player.sliding ? 0.25 : -this.player.lean * 0.12;
    const { speed, grounded, dip, sprinting } = this.player;
    this.weapon.update(dt, speed, grounded, ads, reload, draw, dip, tilt, sprinting);
  }

  /** Bullet cone half-angle in radians. */
  private spread() {
    const spec = WEAPONS[this.equipped];
    // Slow movement keeps a gun accurate; running does not.
    // Sliding is far steadier than running at the same speed.
    const movement = Math.max(0, this.player.speed - 1.7) * spec.moveSpread * (this.player.sliding ? 0.35 : 1);
    const air = this.player.grounded ? 0 : 0.07;
    const stance = this.player.crouching ? 0.65 : 1;
    const settled = !spec.scope || Math.abs(this.camera.fov - spec.adsFov) < 3;
    const aim = this.hud.ads && settled ? spec.adsSpread : 1;
    return (spec.spread * aim + movement + air + this.bloom) * stance;
  }

  private reload() {
    const spec = WEAPONS[this.equipped];
    if (this.reloadTime > 0 || this.magazines[spec.id] === spec.mag) return;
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
    const aim = new THREE.Euler(this.player.pitch + this.recoilPitch, this.player.yaw + this.recoilYaw, 0, "YXZ");
    const local = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyEuler(aim);
    const muzzle = local(this.hud.ads ? 0 : 0.14, this.hud.ads ? -0.09 : -0.13, -0.7).add(origin);

    const wander = (cone: number) => new THREE.Vector3().randomDirection().multiplyScalar(cone * Math.random());
    const centre = local(0, 0, -1).add(wander(this.spread())).normalize();
    const shot: Shot = { weapon: spec, hit: false, head: false };
    for (let i = 0; i < spec.pellets; i++) {
      const direction = centre.clone().add(wander(spec.pelletSpread)).normalize();
      this.ballistics.fire(origin, direction, muzzle, shot);
    }

    // Brass leaves to the right and keeps the player's momentum.
    const ejection = local(1.4 + Math.random(), 1 + Math.random(), 0.2).add(this.player.velocity);
    this.effects.casing(local(0.16, -0.12, -0.4).add(origin), ejection, () => this.sound.casing());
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
    const control = (this.hud.ads ? 0.75 : 1) * (this.player.crouching ? 0.8 : 1);
    this.recoilPitch = Math.min(0.2, this.recoilPitch + climb * control);
    this.recoilYaw += (drift + (Math.random() - 0.5) * 0.0024) * control;
    this.punch += (Math.random() - 0.5) * (0.008 + climb * 0.5);
    this.bloom = Math.min(spec.maxBloom, this.bloom + spec.bloom);
  }

  /** Scoring counts each trigger pull once, however many pellets land. */
  private registerHit(bot: Bot, zone: HitZone, distance: number, shot: Shot) {
    const live = this.hud.phase === "live";
    const head = zone === "head";
    const firstHit = !shot.hit;
    const firstHead = head && !shot.head;
    shot.hit = true;
    if (head) shot.head = true;
    const killed = bot.hit(damageAt(shot.weapon, zone, distance));

    if (live) {
      if (firstHit) {
        this.hud.hits += 1;
        this.hud.score += 10;
      }
      if (firstHead) {
        this.hud.headshots += 1;
        this.hud.score += 15;
      }
      if (killed) {
        this.hud.kills += 1;
        this.hud.score += shot.head ? 150 : 100;
      }
    }

    if (firstHit || firstHead || killed) {
      this.hud.hitMarker = {
        id: this.hud.hitMarker.id + 1,
        kind: killed ? "kill" : shot.head ? "head" : "hit",
      };
      if (firstHead) this.sound.headshot();
      else if (firstHit) this.sound.hit();
    }
    if (killed) this.sound.kill();
  }

  private regenerate(dt: number) {
    this.sinceHurt += dt;
    if (this.health > 0 && this.sinceHurt > REGEN_DELAY) {
      this.health = Math.min(100, this.health + REGEN_PER_SECOND * dt);
      this.hud.health = Math.ceil(this.health);
    }
  }

  private updateBots(dt: number) {
    const eye = this.player.eye;
    const combat = this.hud.phase === "live";

    for (const bot of this.bots) {
      bot.group.updateMatrixWorld();
      const shot = bot.update(
        dt,
        eye,
        this.player.speed,
        this.settings.difficulty,
        this.level.solids,
        combat,
        this.nav,
        this.bots,
      );
      if (!shot) continue;

      const target = eye.clone();
      target.y -= 0.25;
      if (!shot.hit) target.add(new THREE.Vector3().randomDirection().multiplyScalar(0.9));
      this.effects.tracer(shot.muzzle, target, "enemy");
      this.sound.enemyShot(shot.distance);

      if (shot.hit) {
        this.health = Math.max(0, this.health - shot.damage);
        this.hud.health = Math.ceil(this.health);
        this.sinceHurt = 0;
        const dx = shot.muzzle.x - eye.x;
        const dz = shot.muzzle.z - eye.z;
        const sin = Math.sin(this.player.yaw);
        const cos = Math.cos(this.player.yaw);
        const ahead = -dx * sin - dz * cos;
        const right = dx * cos - dz * sin;
        this.hud.damage = { id: this.hud.damage.id + 1, angle: Math.atan2(right, ahead) };
        this.sound.hurt();
      }
    }

    this.bots = this.bots.filter((bot) => {
      if (bot.removable) bot.dispose();
      return !bot.removable;
    });

    const alive = this.bots.filter((bot) => !bot.dead).length;
    if (alive < DIFFICULTY[this.settings.difficulty].bots) {
      this.respawnTimer += dt;
      if (this.respawnTimer > 0.6) {
        this.respawnTimer = 0;
        this.spawnBot();
      }
    }
  }

  private spawnBot() {
    const free = this.level.spawns.filter(
      (spawn) =>
        spawn.distanceTo(this.player.position) > 8 &&
        this.bots.every((bot) => bot.dead || bot.position.distanceTo(spawn) > 3),
    );
    if (free.length === 0) return;
    // In a large arena, keep targets close enough that there is always a fight.
    const near = free.filter((spawn) => spawn.distanceTo(this.player.position) < 30);
    const choices = near.length > 0 ? near : free;
    const bot = new Bot(choices[Math.floor(Math.random() * choices.length)]);
    this.bots.push(bot);
    this.scene.add(bot.group);
  }

  private clearBots() {
    for (const bot of this.bots) bot.dispose();
    this.bots = [];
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
    const fov = this.hud.ads ? spec.adsFov : HIP_FOV + rush;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, fov, 0.25);
      this.camera.updateProjectionMatrix();
    }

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
