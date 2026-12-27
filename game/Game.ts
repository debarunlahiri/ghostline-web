import * as THREE from "three";
import { DROP_BEAT, FINALE_SECONDS, INTRO_SECONDS } from "./audio/finale";
import { SUIT_SECTOR } from "./enemies";
import { Habits } from "./bots/habits";
import { LOADOUT, loadoutFor, WEAPONS } from "./arsenal";
import { keyName, loadBindings, type Action } from "./controls";
import {
  DEFAULT_SETTINGS,
  DURATIONS,
  INITIAL_HUD,
  QUALITY,
  MAPS,
  LOW_HEALTH,
  ARMOUR,
  type HudState,
  type Settings,
} from "./config";
import { Director } from "./director";
import {
  alarmLamps,
  boostLamps,
  danceLamps,
  dimLamps,
  finaleLamps,
  sweepLamps,
} from "./glow";
import {
  buildArena,
  buildDistrict,
  buildDockyard,
  buildWarzone,
  GATE_Z,
  type WarzoneLevel,
} from "./level";
import { NavGrid } from "./nav";
import { SniperMission } from "./sniper/mission";
import { loadSetup } from "./sniper/loadout";
import {
  SPRINT_OUT_SECONDS,
  fullMags,
  fullReserves,
  OPENING_SECONDS,
  MAX_GRENADES,
  MAX_SHELLS,
} from "./session/constants";
import { GameInput } from "./session/input";
import { ammoFor } from "./session/scoring";
import type { Cheats } from "./session/state";

const BUILDERS = {
  bay: buildArena,
  district: buildDistrict,
  dockyard: buildDockyard,
  warzone: buildWarzone,
};

export class Game extends GameInput {
  private readonly observer: ResizeObserver;

  constructor(container: HTMLElement, onHud: (hud: HudState) => void) {
    super(container, onHud);
    this.loadLevel();
    this.player.reset(this.level.start);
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
    this.sound.setMusicVolume(this.settings.musicVolume);
    // Holding a button to stay down would tie up a thumb.
    this.player.holdProne = !this.touch && this.settings.proneMode === "hold";
    this.settings.bindings = loadBindings(this.settings.bindings);
    if (!(this.settings.quality in QUALITY)) this.settings.quality = "auto";
    if (!(this.settings.map in MAPS)) this.settings.map = "district";
    this.settings.sniper = loadSetup(this.settings.sniper);
    this.applyGraphics();
    this.resize();
    // The menu shows the map that is about to be played.
    if (this.hud.phase === "menu") {
      this.loadLevel();
      this.player.reset(this.level.start);
    }
  }

  /** Begins a fresh round. Only the dev tools start past sector 1. */
  start(sector = 1) {
    this.sound.unlock();
    this.resetRound(sector);
    // The training bay waits in its corridor; free roam starts at once.
    this.hud.phase = this.settings.mode === "timed" ? "warmup" : "live";
    if (this.hud.phase === "live") this.quiet = OPENING_SECONDS;
    if (this.mission) {
      this.announce("WAR ZONE", "Take out the goons. Spare the civilians.");
    } else if (this.hud.phase === "live" || sector > 1) {
      const { headline } = this.director.rules;
      this.announce(`SECTOR ${sector}`, headline);
    }
    if (this.director.rules.sector === SUIT_SECTOR) this.sound.playFight();
    this.hud.paused =
      !this.touch && document.pointerLockElement !== this.renderer.domElement;
    this.emit();
    this.lock();
  }

  resume() {
    if (this.hud.phase !== "warmup" && this.hud.phase !== "live") return;
    this.sound.unlock();
    if (!this.touch) return this.lock();
    this.hud.paused = false;
    this.emit();
  }

  setCheats(cheats: Cheats) {
    this.cheats = { ...cheats };
    if (cheats.godMode || cheats.infiniteAmmo) this.hud.dev = true;
    this.emit();
  }

  /** Dev tools: a fresh round that begins at the given sector. */
  jumpToSector(sector: number) {
    // Sectors do not exist in sniper mode.
    if (this.settings.mode === "sniper") return;
    this.start(Math.min(SUIT_SECTOR, Math.max(1, Math.floor(sector))));
    this.hud.dev = true;
    this.emit();
  }

  /** Dev tools: ends the current sector as if its quota had been met. */
  clearSector() {
    if (this.hud.phase !== "warmup" && this.hud.phase !== "live") return;
    if (this.mission || this.director.breather > 0) return;
    this.hud.dev = true;
    this.hud.phase = "live";
    this.clearBots();
    this.director.clear();
    if (this.director.rules.sector !== SUIT_SECTOR)
      this.announce("SECTOR CLEAR", "Resupplied. Get ready.");
    this.resupply();
    this.emit();
    this.resume();
  }

  /** Dev tools: straight to the show after the last sector. */
  playFinale() {
    this.jumpToSector(SUIT_SECTOR);
    this.clearSector();
  }

  /** Dev tools: full health, armour and ammunition. */
  refill() {
    if (this.hud.phase !== "warmup" && this.hud.phase !== "live") return;
    this.hud.dev = true;
    this.mission?.refill();
    this.resupply();
    this.magazines = fullMags(this.director.rules.sector);
    this.reloadTime = 0;
    this.armour = this.hud.armour = ARMOUR.max;
    this.hud.plates = ARMOUR.carry;
    this.hud.grenades = MAX_GRENADES;
    this.hud.shells = MAX_SHELLS;
    this.hud.ammo = this.magazines[this.equipped];
    this.emit();
  }

  quit() {
    this.resetRound();
    this.endMission();
    this.hud.phase = "menu";
    this.hud.paused = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.emit();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    // First, so that nothing failing below can leave a song playing.
    this.sound.stopMusic();
    this.abort.abort();
    this.observer.disconnect();
    if (document.pointerLockElement === this.renderer.domElement)
      document.exitPointerLock();
    this.clearBots();
    this.endMission();
    this.effects.clear();
    this.pickups.dispose();
    this.grenades.dispose();
    this.disco.dispose();
    this.fireworks.dispose();
    // Levels that are not on screen still need freeing.
    for (const entry of Object.values(this.levels)) {
      if (entry && entry.level !== this.level)
        this.scene.add(entry.level.group);
    }
    for (const entry of Object.values(this.levels)) {
      if (!entry) continue;
      entry.level.sun.shadow.dispose();
      entry.level.dispose();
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
    this.glow?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /** Swaps in the map for the chosen mode, building it the first time. */
  private loadLevel() {
    const { mode, map } = this.settings;
    const key = mode === "timed" ? "bay" : mode === "sniper" ? "warzone" : map;
    // Leaving sniper mode takes its crowd with it.
    if (mode !== "sniper") this.endMission();
    // Ranges here run to hundreds of metres.
    this.camera.near = mode === "sniper" ? 0.2 : 0.05;
    this.camera.far = mode === "sniper" ? 900 : 160;
    this.camera.updateProjectionMatrix();
    let entry = this.levels[key];
    if (!entry) {
      const level = BUILDERS[key]();
      entry = this.levels[key] = {
        level,
        nav: new NavGrid(level.solids, level.bounds),
      };
    }
    if (entry.level === this.level) return;
    this.level?.group.removeFromParent();
    this.level = entry.level;
    this.nav = entry.nav;
    this.level.sun.castShadow = this.settings.shadows;
    boostLamps(this.level.group, this.settings.glow);
    this.scene.add(this.level.group);
    this.scene.background = this.level.sky;
    this.scene.fog = this.level.fog;
  }

  private endMission() {
    this.mission?.dispose();
    this.mission = null;
    this.weapon.suppress(false);
  }

  private beginMission() {
    this.mission = new SniperMission({
      scene: this.scene,
      camera: this.camera,
      level: this.level as WarzoneLevel,
      nav: this.nav,
      effects: this.effects,
      sound: this.sound,
      player: this.player,
      weapon: this.weapon,
      settings: this.settings,
      setup: this.settings.sniper,
      hud: () => this.hud,
      announce: (title, detail) => this.announce(title, detail),
      hurt: (damage, from) => this.hurt(damage, from),
      heal: (amount) => this.heal(amount),
      infiniteAmmo: () => this.cheats.infiniteAmmo,
      equip: (id) => {
        this.equipped = id;
        this.weapon.equip(id);
        this.weapon.suppress(
          id === "sniper" || this.settings.sniper.carbine === "suppressor",
        );
      },
    });
    this.equipped = "sniper";
    this.weapon.equip("sniper");
    this.weapon.suppress(true);
  }

  private resetRound(sector = 1) {
    this.endMission();
    // Before the level changes, so the right lamps are put back.
    this.stopDance();
    this.sound.stopMusic();
    this.disco.hide();
    this.fireworks.clear();
    this.clearBots();
    this.loadLevel();
    this.pickups.clear();
    this.grenades.clear();
    this.director = new Director(this.settings.difficulty, sector);
    this.applyTheme();
    this.reserves = fullReserves(sector);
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
    this.magazines = fullMags(sector);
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
    this.armour = 0;
    this.plateless = 0;
    this.plateTime = 0;
    this.caches = 0;
    this.juggernaut = false;
    this.slamWait = 0;
    this.launcherWait = 0;
    this.aimingThrow = false;
    this.habits = new Habits(this.settings.difficulty);
    const { duration, mode } = this.settings;
    this.hud = {
      ...INITIAL_HUD,
      mode,
      duration,
      timeLeft: duration,
      quota: this.director.rules.quota,
      sector,
      dev: this.cheats.godMode || this.cheats.infiniteAmmo,
    };
    if (this.director.rules.sector === SUIT_SECTOR) this.suitUp();
    // The training bay has targets waiting; in free roam they drop in.
    if (mode === "timed") this.fill();
    if (mode === "sniper") this.beginMission();
  }

  private readonly tick = (time: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = (time - (this.lastTime || time)) / 1000;
    this.lastTime = time;

    this.sound.holdFinale(this.hud.paused);
    const active =
      !this.hud.paused &&
      (this.hud.phase === "warmup" || this.hud.phase === "live");
    if (active) {
      // A slow machine takes two steps a frame, so the game does not crawl.
      const total = Math.min(elapsed, 0.1);
      const steps = Math.ceil(total / 0.05);
      for (let i = 0; i < steps; i++) this.update(total / steps);
      this.adaptResolution(elapsed);
      this.measureFps(elapsed);
    }
    this.render();
  };

  private update(dt: number) {
    const { step, landing, slid, parkour, fallDamage } = this.player.update(
      dt,
      this.keys,
      this.level.solids,
      (this.mission ? this.mission.mobility : WEAPONS[this.equipped].mobility) *
        (this.hud.ads && WEAPONS[this.equipped].scope ? 0.5 : 1),
      !this.juggernaut &&
        !this.firing &&
        !this.aiming &&
        this.triggerBuffer <= 0 &&
        this.tossTime === 0,
    );
    if (parkour) this.sound.whoosh();
    if (fallDamage > 0) this.hurt(fallDamage, undefined, true);
    this.sprintOut = this.player.sprinting
      ? SPRINT_OUT_SECONDS
      : Math.max(0, this.sprintOut - dt);
    if (step) this.sound.footstep();
    if (slid) this.sound.slide();
    if (landing > 0) this.sound.land(landing);

    if (this.mission) return this.updateMission(this.mission, dt);

    if (this.hud.phase === "warmup" && this.player.position.z < GATE_Z) {
      this.hud.phase = "live";
      this.sound.start();
      this.emit();
    }

    if (this.hud.phase === "live") this.habits.update(dt, this.player);
    this.updateActions(dt);
    this.updateWeapon(dt);
    this.updateBots(dt);
    this.ballistics.update(
      dt,
      this.level.solids,
      this.bots,
      (bot, zone, distance, shot, from, through) =>
        this.registerHit(bot, zone, distance, shot, from, through),
    );
    this.grenades.update(dt, this.level.solids, (at, friendly) =>
      this.explode(at, friendly),
    );
    this.pickups.update(
      dt,
      this.player.position,
      (kind, load) => this.collect(kind, load),
      (kind, load) => {
        const text = {
          health: "Health already full",
          armour: "Armour plates already full",
          ammo: load
            ? `${WEAPONS[ammoFor(load)].name} ammo already full`
            : "Ammo already full for all weapons",
          grenade: "Frag grenades already full",
        };
        this.hud.feed = { id: this.hud.feed.id + 1, text: text[kind] };
      },
    );
    this.effects.update(dt, this.level.solids);
    this.fireworks.update(dt);
    this.updateSector(dt);
    this.updateLegs(dt);

    if (this.hud.phase === "live") {
      this.hud.elapsed += dt;
      // The clock stops once the last sector is down, so the show is not cut.
      if (this.settings.mode === "timed" && !this.hud.cleared)
        this.hud.timeLeft = Math.max(0, this.hud.timeLeft - dt);
      if (this.hud.timeLeft === 0 || this.hud.health === 0) this.finish();
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 1 / 30) {
      this.hudTimer = 0;
      this.emit();
    }
  }

  private updateMission(mission: SniperMission, dt: number) {
    const ended = mission.update(dt, this.keys, this.aiming, this.firing);
    this.effects.update(dt, this.level.solids);
    this.updateLegs(dt);
    this.hud.elapsed += dt;
    if (ended === "won") this.hud.won = true;
    if (ended || this.hud.health === 0) return this.finish();
    this.hudTimer += dt;
    if (this.hudTimer >= 1 / 30) {
      this.hudTimer = 0;
      this.emit();
    }
  }

  private updateSector(dt: number) {
    if (this.hud.phase !== "live") return;
    if (this.director.update(dt)) {
      const { sector, headline } = this.director.rules;
      this.applyTheme();
      const unlocked = loadoutFor(sector).filter(
        (id) => WEAPONS[id].sector === sector,
      );
      const news = unlocked
        .map((id) => {
          const slot = `weapon${LOADOUT.indexOf(id) + 1}` as Action;
          const how = this.touch
            ? "tap SWAP"
            : `press ${keyName(this.settings.bindings[slot])}`;
          return ` ${WEAPONS[id].short} unlocked: ${how}.`;
        })
        .join("");
      this.announce(`SECTOR ${sector}`, headline + news);
      // Each sector starts you full, with more than the last.
      this.magazines = fullMags(sector);
      this.reserves = fullReserves(sector);
      this.reloadTime = 0;
      if (sector === SUIT_SECTOR) {
        this.suitUp();
        this.sound.playFight();
      } else if (this.juggernaut) this.standDown();
      this.sound.start();
    }
    if (this.director.won) {
      this.hud.won = true;
      this.finish();
      return;
    }
    // The lights celebrate for as long as the break after a cleared sector.
    const { breather } = this.director;
    const last = this.director.rules.sector === SUIT_SECTOR;
    if (breather > 0) this.hud.cleared = last;
    if (last && breather > FINALE_SECONDS) {
      // A moment to take it in: the fight song dies away and the lights sink.
      const left = (breather - FINALE_SECONDS) / INTRO_SECONDS;
      this.sound.fadeFight(left);
      this.dance = 0;
      dimLamps(this.level.group, this.settings.glow, left);
    } else if (breather > 0) {
      if (last && this.dance === 0) this.sound.playFinale();
      this.dance += dt;
      if (last) {
        const beat = this.sound.finaleBeat(this.dance);
        const dropped = beat >= DROP_BEAT;
        finaleLamps(this.level.group, this.settings.glow, beat, dropped);
        this.disco.update(this.player.position, beat, dropped);
        this.danceBots(dt, beat);
        // Fireworks on the beat: every other one, then every one.
        const count = Math.floor(beat);
        if (count !== this.lastBeat && (dropped || count % 2 === 0)) {
          this.firework(count);
          // A second on every other beat of the chorus, a third on each bar.
          if (dropped && count % 2 === 0) this.firework(count + 3);
          if (dropped && count % 4 === 2) this.firework(count + 5);
        }
        this.lastBeat = count;
        // One crossing every two beats of the song.
        this.sweep(Math.max(0, beat) / 2);
      } else {
        danceLamps(
          this.level.group,
          this.settings.glow,
          this.dance,
          this.director.rules.sector,
        );
        this.sweep(this.dance / 1.4);
      }
    } else if (this.health <= LOW_HEALTH) {
      this.disco.hide();
      this.dance += dt;
      alarmLamps(this.level.group, this.settings.glow, this.dance);
    } else {
      this.disco.hide();
      this.stopDance();
    }
    const boss = this.bots.find(
      (bot) => !bot.dead && bot.type.id === "juggernaut",
    );
    this.hud.boss = boss ? boss.healthLeft : 0;
    this.hud.sector = this.director.rules.sector;
    this.hud.sectorKills = this.director.sectorKills;
    this.hud.quota = this.director.rules.quota;
    this.hud.combo = this.director.combo;
  }

  private sweep(turns: number) {
    sweepLamps(turns, this.renderer.domElement.width);
  }

  private firework(beat: number) {
    // Mostly ahead of the player, so they are seen.
    const angle = this.player.yaw + (Math.random() - 0.5) * 2.4;
    // Far enough out that the high bursts are still in view.
    const reach = 24 + Math.random() * 18;
    const at = this.player.position.clone();
    at.x -= Math.sin(angle) * reach;
    at.z -= Math.cos(angle) * reach;
    const from = at.clone();
    at.y += 19 + Math.random() * 11;
    // It climbs for one beat of the song, so it bursts on the next.
    this.fireworks.launch(from, at, (beat % 8) / 8, 60 / 112);
  }

  private finish() {
    this.hud.phase = "over";
    // The view comes back out of the scope behind the results.
    if (this.mission) this.hud.ads = false;
    this.sound.stopMusic();
    this.disco.hide();
    this.cancelThrow();
    this.hud.paused = false;
    this.firing = false;
    this.aiming = false;
    this.keys.clear();
    this.sound.end();
    if (document.pointerLockElement) document.exitPointerLock();
    this.emit();
  }
}
