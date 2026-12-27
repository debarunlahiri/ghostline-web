import * as THREE from "three";
import { formatNumber } from "../format";
import { firstBlock } from "../bots/sight";
import type { Impact } from "./ballistics";
import { CARBINE } from "./carbine";
import { reynolds, solve, stability } from "./physics";
import { ACCESSORIES } from "./loadout";
import { ZEROS, CIVILIAN_PENALTY } from "./tuning";
import { MissionBase } from "./mission-base";

/** What the round tells the player: hits, the last shot and the HUD. */
export abstract class MissionReport extends MissionBase {
  protected land(impact: Impact) {
    const { actor, zone, point, origin, distance, energy } = impact;
    this.recordShot(impact);
    const hud = this.context.hud();
    const { sound } = this.context;
    if (!actor) {
      sound.strike("masonry", distance);
      return this.crowd.impact(point, origin);
    }
    if (actor.dead) return;
    const civilian = actor.kind === "civilian";
    const unaware = !this.crowd.detected && actor.suspicion === 0;
    const first = actor.health === 100;
    // Wounding follows the energy left to be given up.
    const damage = 100 * Math.sqrt(energy / 2600);
    const killed = this.crowd.struck(actor, damage, zone, origin);
    hud.hits += 1;
    sound.strike("flesh", distance);

    if (civilian) {
      if (!first) return;
      this.civiliansHit += 1;
      hud.score -= CIVILIAN_PENALTY;
      this.context.announce(
        "CIVILIAN HIT",
        `−${CIVILIAN_PENALTY} points. Check your target.`,
      );
      return;
    }
    const head = zone === "head";
    if (head) hud.headshots += 1;
    // The spotter's call comes a moment after the hit is seen.
    const call = (text: string) =>
      this.later(0.6, () => {
        const now = this.context.hud();
        now.feed = { id: now.feed.id + 1, text };
      });
    if (!killed) return call(`Hit, still moving · ${Math.round(distance)} m`);
    const names = ["GOON"];
    let score = 100;
    if (head) {
      names.push("HEADSHOT");
      score += 50;
    }
    if (unaware) {
      names.push("UNSEEN");
      score += 50;
    }
    if (distance > 150) {
      names.push("LONG SHOT");
      score += Math.round(distance / 2);
    }
    this.longest = Math.max(this.longest, Math.round(distance));
    hud.kills += 1;
    hud.score += score;
    call(
      `${names.join(" · ")} · ${Math.round(distance)} m  +${formatNumber(score)}`,
    );
  }

  /** The figures behind the last shot, shown for a few seconds. */
  protected recordShot({
    load,
    distance,
    speed,
    mach,
    time,
    energy,
    spin,
    deflected,
    point,
    origin,
  }: Impact) {
    const yaw = Math.atan2(origin.x - point.x, origin.z - point.z);
    const elevation =
      load === this.carbineLoad ? this.carbineZero : this.zeroElevation;
    const flight = solve(
      load,
      this.air,
      Math.max(1, Math.hypot(point.x - origin.x, point.z - origin.z)),
      this.wind,
      yaw,
      elevation,
    );
    this.shot = {
      until: this.time + 7,
      distance: Math.round(distance),
      time,
      speed: Math.round(speed),
      mach,
      energy: Math.round(energy),
      momentum: load.cartridge.mass * speed,
      drop: flight.drop,
      drift: flight.drift,
      spin: Math.round(spin),
      deflected,
    };
  }

  /** Distance to whatever the crosshair rests on. */
  protected measure() {
    const { camera, level } = this.context;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    const from = camera.position;
    const far = from.clone().addScaledVector(direction, 600);
    let best = firstBlock(from, far, level.solids)?.distance ?? Infinity;
    const ray = new THREE.Ray(from, direction);
    const meshes = this.crowd.actors.flatMap((actor) =>
      ray.distanceSqToPoint(actor.chest) < 4 ? actor.hitMeshes : [],
    );
    this.raycaster.set(from, direction);
    this.raycaster.far = Math.min(best, 600);
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    if (hit) best = hit.distance;
    this.range = Number.isFinite(best) ? best : null;
  }

  protected report(dt: number, ads: boolean) {
    const { camera, player, setup } = this.context;
    const hud = this.context.hud();
    this.rangeWait -= dt;
    if (ads && this.rangeWait <= 0) {
      this.rangeWait = 0.1;
      this.measure();
    }
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    const { x, z } = this.wind;
    const cross = x * cos - z * sin;
    const along = -x * sin - z * cos;
    const reading = setup.accessory !== "killflash";
    let hold: { up: number; right: number } | null = null;
    if (
      ads &&
      this.scoped &&
      setup.accessory === "computer" &&
      this.range &&
      this.range > 20
    ) {
      const flight = solve(
        this.load,
        this.air,
        this.range,
        this.wind,
        player.yaw,
        this.zeroElevation,
      );
      hold = {
        up: (flight.drop / this.range) * 1000,
        right: (-flight.drift / this.range) * 1000,
      };
    }
    // Left alone, the eye and hand bring a new distance sharp almost at once.
    if (!this.manualFocus && this.range)
      this.focus = THREE.MathUtils.damp(this.focus, this.range, 9, dt);
    const softness = this.range ? Math.abs(1 / this.range - 1 / this.focus) : 0;
    const spread = this.carbine.spread;
    hud.sniper = {
      arms: this.arms,
      barrel: Math.round(this.air.celsius + this.carbine.heat),
      growth: this.carbine.expansion * 1000,
      spread: spread === null ? null : spread * 1000,
      eyeX: this.handling.eyeX,
      eyeY: this.handling.eyeY,
      lungs: this.handling.lungs,
      zoom: this.zoom,
      milUnits: (0.05 / half) * Math.max(1, 1 / camera.aspect),
      zero: this.scoped ? ZEROS[this.zero] : 100,
      focus: this.manualFocus ? Math.round(this.focus) : null,
      blur: !this.scoped
        ? 0
        : Math.min(2.5, Math.max(0, softness * this.zoom * 45 - 0.4)),
      range: reading && this.range ? Math.round(this.range) : null,
      hold,
      wind: {
        speed: Math.hypot(x, z),
        angle: Math.atan2(cross, along),
        exact:
          setup.accessory === "windmeter" || setup.accessory === "computer",
      },
      breath: this.breath,
      holding: this.holding,
      winded: this.winded,
      heart: Math.round(this.heart),
      goons: this.crowd.goons,
      civilians: this.crowd.civilians,
      civiliansHit: this.civiliansHit,
      awareness: this.crowd.awareness,
      status: this.crowd.status,
      calling: this.crowd.calling,
      longest: this.longest,
      shot: this.shot && this.shot.until > this.time ? this.shot : null,
      weather: {
        celsius: Math.round(this.air.celsius),
        hectopascals: Math.round(this.air.pressure / 100),
        humidity: Math.round(this.air.humidity * 100),
        density: this.air.density,
        speedOfSound: Math.round(this.air.speedOfSound),
        latitude: Math.round(this.air.latitude),
        muzzle: Math.round(this.load.velocity),
        stability: this.load.stability,
        reynolds: reynolds(this.ammo, this.load.velocity, this.air),
      },
      ammoName: this.scoped
        ? `${this.ammo.label} · ${ACCESSORIES[setup.accessory].label}`
        : `${CARBINE.name} · ${this.carbineMuzzle.label}`,
    };
  }
}
