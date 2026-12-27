import * as THREE from "three";
import { hasLineOfSight } from "../bots/sight";
import type { Difficulty } from "../config";
import type { WarzoneLevel } from "../level/warzone";
import type { NavGrid } from "../nav";
import { Actor, createWardrobe, type ActorKind } from "./actors";
import type { Alert } from "./types";

/** How hard the town is, by difficulty. */
export const RULES = {
  rookie: {
    goons: 10,
    sight: 40,
    notice: 0.08,
    radio: 3.5,
    accuracy: 0.3,
    damage: 7,
    backup: [4, 3],
    wind: [0.5, 3],
  },
  agent: {
    goons: 14,
    sight: 55,
    notice: 0.13,
    radio: 2.8,
    accuracy: 0.45,
    damage: 9,
    backup: [5, 4],
    wind: [1.5, 5.5],
  },
  phantom: {
    goons: 18,
    sight: 70,
    notice: 0.19,
    radio: 2,
    accuracy: 0.6,
    damage: 12,
    backup: [7, 6],
    wind: [3, 8],
  },
} as const;

const CIVILIANS = 18;
/** Seconds from the alarm to each wave of backup. */
const WAVES = [7, 40];
const FIRE_RANGE = 240;
/** Eye heights of a goon on his feet and down on one knee. */
const STANDING = 1.6;
const CROUCHED = 1.1;
/** How near two people can stand before they are eased apart. */
const ELBOW_ROOM = 0.6;

/** What a goon can make out about the sniper. */
export interface Sniper {
  eye: THREE.Vector3;
  feet: THREE.Vector3;
  speed: number;
  stance: "stand" | "crouch" | "prone";
  /** How bright the scope lens is to someone looking into it; 0 when hidden. */
  glint: number;
}

export interface CrowdEvents {
  announce(title: string, detail: string): void;
  /** A goon fired a burst; `landed` rounds of it struck the sniper. */
  gunfire(
    muzzle: THREE.Vector3,
    landed: number,
    damage: number,
    blocked: THREE.Vector3[],
  ): void;
  siren(): void;
}

/** Every goon and civilian, what they know, and what they do about it. */
export class Crowd {
  readonly actors: Actor[] = [];
  private readonly wardrobe = createWardrobe();
  private readonly rules;
  /** A body has been found: everyone is looking. */
  private searching = false;
  /** The sniper has been made out: sirens, backup and a raid. */
  private raided = false;
  private readonly lastSeen = new THREE.Vector3();
  private sinceSiren = 0;
  private sinceAlarm = 0;
  private wave = 0;
  private clock = 0;
  /** Only so many routes are planned in one frame. */
  private plans = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly level: WarzoneLevel,
    private readonly nav: NavGrid,
    difficulty: Difficulty,
    private readonly events: CrowdEvents,
  ) {
    this.rules = RULES[difficulty];
    const { posts, towers, streets } = level;
    const onTowers = Math.min(towers.length, this.rules.goons);
    for (let i = 0; i < onTowers; i++) this.add("goon", towers[i]);
    for (let i = 0; i < this.rules.goons - onTowers; i++)
      this.add(
        "goon",
        this.near(posts[i % posts.length], i < posts.length ? 1 : 5),
      );
    for (let i = 0; i < CIVILIANS; i++)
      this.add("civilian", this.near(streets[i % streets.length], 2));
    this.pairOff("civilian");
    this.pairOff("goon");
  }

  get goons() {
    const alive = this.actors.filter(
      (a) => a.kind === "goon" && !a.dead,
    ).length;
    // Backup on its way still has to be dealt with.
    const coming = this.raided
      ? this.rules.backup.slice(this.wave).reduce((sum, n) => sum + n, 0)
      : 0;
    return alive + coming;
  }

  get civilians() {
    return this.actors.filter((a) => a.kind === "civilian" && !a.dead).length;
  }

  get detected() {
    return this.raided;
  }

  get status(): Alert {
    if (this.raided) return "detected";
    if (this.searching) return "searching";
    return this.actors.some(
      (a) => !a.dead && a.kind === "goon" && a.suspicion > 0,
    )
      ? "suspicious"
      : "unaware";
  }

  get awareness() {
    if (this.raided) return 1;
    return Math.max(0, ...this.actors.map((a) => (a.dead ? 0 : a.awareness)));
  }

  /** Seconds until the quickest radio call gets through; 0 when none. */
  get calling() {
    const calls = this.actors
      .filter((a) => a.calling > 0)
      .map((a) => a.calling);
    return calls.length && !this.raided ? Math.min(...calls) : 0;
  }

  private add(kind: ActorKind, at: THREE.Vector3) {
    const actor = new Actor(kind, at, this.wardrobe, this.actors.length);
    this.actors.push(actor);
    this.scene.add(actor.group);
    return actor;
  }

  /** Stands a few of them together in pairs, face to face, talking. */
  private pairOff(kind: ActorKind) {
    const people = this.alive(kind).filter((a) => a.home.y < 2);
    for (let i = 0; i + 1 < people.length; i += 4) {
      const [a, b] = [people[i], people[i + 1]];
      b.position.copy(
        this.near(a.position.clone().add(new THREE.Vector3(1.4, 0, 0)), 0.6),
      );
      b.home.copy(b.position);
      a.partner = b;
      b.partner = a;
      a.heading = Math.atan2(
        b.position.x - a.position.x,
        b.position.z - a.position.z,
      );
      b.heading = a.heading + Math.PI;
      a.idle = b.idle = 25 + Math.random() * 30;
    }
  }

  private near(point: THREE.Vector3, radius: number) {
    return this.nav.randomPointNear(point, radius) ?? point.clone();
  }

  private alive(kind: ActorKind) {
    return this.actors.filter((a) => a.kind === kind && !a.dead);
  }

  // ---- What the sniper's shots give away ----

  /** The muzzle report, which carries only as far as the suppressor lets it. */
  heardShot(origin: THREE.Vector3, radius: number) {
    for (const actor of this.actors) {
      if (actor.dead) continue;
      const distance = actor.position.distanceTo(origin);
      if (distance > radius) continue;
      if (actor.kind === "civilian") this.panic(actor);
      else {
        this.suspect(actor, origin);
        actor.awareness = Math.min(
          0.99,
          actor.awareness + 0.45 * (1 - distance / radius),
        );
      }
    }
  }

  /** The crack of a supersonic round going by. */
  crack(from: THREE.Vector3, to: THREE.Vector3, origin: THREE.Vector3) {
    const stretch = new THREE.Line3(from, to);
    const close = new THREE.Vector3();
    for (const actor of this.actors) {
      if (actor.dead) continue;
      const chest = actor.chest;
      if (stretch.closestPointToPoint(chest, true, close).distanceTo(chest) > 5)
        continue;
      if (actor.kind === "civilian") this.panic(actor);
      else this.suspect(actor, origin);
    }
  }

  /** Dust jumping off a wall or the ground nearby. */
  impact(point: THREE.Vector3, origin: THREE.Vector3) {
    for (const actor of this.actors) {
      if (actor.dead) continue;
      const distance = actor.position.distanceTo(point);
      if (actor.kind === "civilian") {
        if (distance < 22) this.panic(actor);
      } else if (distance < 12) this.suspect(actor, origin);
    }
  }

  /** Someone was shot. Returns true if it killed them. */
  struck(
    actor: Actor,
    damage: number,
    zone: "head" | "body" | "legs",
    origin: THREE.Vector3,
  ) {
    const killed = actor.hit(damage, zone, origin);
    if (actor.kind === "civilian" && !killed) this.panic(actor);
    if (actor.kind === "goon" && !killed) {
      // Wounded, and on the radio at once.
      this.suspect(actor, origin);
      actor.crouching = true;
      this.call(actor, this.sees(actor, origin));
    }
    // Anyone watching knows exactly what happened.
    for (const other of this.actors) {
      if (other === actor || other.dead) continue;
      if (other.position.distanceTo(actor.position) > 28) continue;
      if (!other.faces(actor.position, 1.2)) continue;
      if (!hasLineOfSight(other.eye, actor.chest, this.level.solids)) continue;
      if (other.kind === "civilian") this.panic(other);
      else {
        this.suspect(other, origin);
        actor.reported = true;
        this.call(other, false);
      }
    }
    return killed;
  }

  // ---- Goons ----

  private suspect(actor: Actor, toward: THREE.Vector3) {
    actor.suspicion = 14;
    actor.resting = false;
    actor.partner = null;
    actor.lookAt = toward.clone();
    actor.route = [];
  }

  private call(actor: Actor, sawSniper: boolean) {
    if (this.raided || (this.searching && !sawSniper)) return;
    if (actor.calling > 0) {
      actor.sawSniper ||= sawSniper;
      return;
    }
    actor.calling = this.rules.radio;
    actor.sawSniper = sawSniper;
    this.events.announce(
      "GOON ON THE RADIO",
      "Drop him before the call gets through.",
    );
  }

  private raid(sniper: Sniper) {
    this.raided = true;
    this.lastSeen.copy(sniper.feet);
    this.sinceAlarm = 0;
    this.sinceSiren = 0;
    this.events.siren();
    this.events.announce(
      "YOU ARE SPOTTED",
      "They are raiding your position. Backup is coming.",
    );
    for (const actor of this.alive("goon")) {
      actor.calling = 0;
      // Weapons up from here on.
      actor.suspicion = 60;
      actor.resting = false;
      actor.partner = null;
      actor.repath = Math.random() * 2;
      actor.route = [];
    }
    for (const actor of this.alive("civilian")) this.panic(actor);
  }

  private search(sniper: Sniper) {
    this.searching = true;
    this.events.announce("BODY FOUND", "The goons know someone is out there.");
    for (const actor of this.alive("goon")) {
      actor.suspicion = 40;
      // They only know which way the town is overlooked from.
      actor.lookAt = sniper.feet
        .clone()
        .add(new THREE.Vector3((Math.random() - 0.5) * 80, 0, 0));
    }
    for (const actor of this.alive("civilian")) this.panic(actor);
  }

  /** Whether a goon could make out a sniper standing at `point`. */
  private sees(actor: Actor, point: THREE.Vector3, height?: number) {
    const eye = actor.eye;
    if (height) eye.y = actor.position.y + height;
    return (
      eye.distanceTo(point) < FIRE_RANGE &&
      hasLineOfSight(eye, point, this.level.solids)
    );
  }

  private route(actor: Actor, to: THREE.Vector3) {
    if (this.plans <= 0) return false;
    this.plans -= 1;
    actor.route = this.nav.path(actor.position, to, false);
    return true;
  }

  private updateGoon(actor: Actor, dt: number, sniper: Sniper) {
    const distance = actor.position.distanceTo(sniper.feet);
    // A goon up a watchtower has no way down, so he stays there.
    const posted = actor.home.y > 2;
    actor.repath -= dt;
    actor.speed = 0;

    // Making out the sniper.
    const watching =
      actor.suspicion > 0 || this.searching || distance < this.rules.sight;
    const inView = actor.faces(sniper.eye, actor.suspicion > 0 ? 0.9 : 1.1);
    const visible = watching && inView && this.sees(actor, sniper.eye);
    if (!this.raided) {
      if (visible) {
        const stance =
          sniper.stance === "prone"
            ? 0.14
            : sniper.stance === "crouch"
              ? 0.45
              : 1;
        const near = THREE.MathUtils.clamp(80 / distance, 0.3, 3);
        const lens = actor.faces(sniper.eye, 0.35) ? 1 + sniper.glint * 1.7 : 1;
        actor.awareness +=
          this.rules.notice *
          stance *
          near *
          lens *
          (1 + sniper.speed * 0.6) *
          (this.searching ? 1.6 : 1) *
          dt;
        if (actor.awareness > 0.35) this.suspect(actor, sniper.feet);
      } else actor.awareness = Math.max(0, actor.awareness - dt * 0.05);
      actor.awareness = Math.min(1, actor.awareness);
      if (actor.awareness === 1) this.call(actor, true);
    }

    // Coming across a body.
    if (!this.raided && !this.searching && actor.calling === 0) {
      for (const body of this.actors) {
        if (!body.dead || body.reported) continue;
        const gap = actor.position.distanceTo(body.position);
        if (gap > this.rules.sight * 0.6 || !actor.faces(body.position, 1))
          continue;
        if (!hasLineOfSight(actor.eye, body.chest, this.level.solids)) continue;
        body.reported = true;
        this.suspect(actor, body.position);
        this.call(actor, false);
        break;
      }
    }

    if (actor.calling > 0) {
      actor.calling -= dt;
      actor.crouching = true;
      if (actor.lookAt) actor.turnTo(actor.lookAt, dt);
      if (actor.calling <= 0) {
        actor.calling = 0;
        if (actor.sawSniper) this.raid(sniper);
        else this.search(sniper);
      }
      return;
    }

    if (this.raided) return this.attack(actor, dt, sniper, distance, posted);

    actor.suspicion = Math.max(0, actor.suspicion - dt);
    if (actor.suspicion > 0) {
      // Stops, gets low and looks toward the trouble.
      actor.crouching = actor.suspicion > 6;
      if (actor.lookAt) actor.turnTo(actor.lookAt, dt);
      return;
    }
    actor.crouching = false;
    this.stroll(actor, dt, 1.2, posted ? 0 : 7);
  }

  private attack(
    actor: Actor,
    dt: number,
    sniper: Sniper,
    distance: number,
    posted: boolean,
  ) {
    // Judged from full height whatever the pose, or ducking behind a wall would
    // lose sight, stand him up, and duck him again, without end.
    const visible = this.sees(actor, sniper.eye, STANDING);
    if (visible) this.lastSeen.copy(sniper.feet);
    // Having stopped to shoot, he stays stopped for a moment.
    if (visible && (actor.marksman || distance < 14)) actor.holding = 2;
    else actor.holding = Math.max(0, actor.holding - dt);
    const holds = posted || actor.holding > 0;
    // He only kneels where he can still shoot from his knee.
    actor.crouching =
      holds && !posted && this.sees(actor, sniper.eye, CROUCHED);
    if (holds) {
      actor.route = [];
      actor.repath = 0;
      actor.turnTo(sniper.feet, dt);
    } else {
      if (actor.repath <= 0 && this.route(actor, this.lastSeen))
        actor.repath = 3 + Math.random() * 2;
      if (!actor.follow(dt, 3.6 * actor.pace * actor.limp, this.nav))
        actor.turnTo(this.lastSeen, dt);
    }

    actor.cooldown -= dt;
    if (actor.cooldown > 0 || !visible || !actor.faces(sniper.eye, 0.5)) return;
    actor.cooldown = 1.5 + Math.random() * 1.8;
    actor.fire();
    // Hard to hit at range, and harder lying down or on the move.
    const chance =
      this.rules.accuracy *
      THREE.MathUtils.clamp(35 / distance, 0.08, 1) *
      (sniper.stance === "prone"
        ? 0.35
        : sniper.stance === "crouch"
          ? 0.6
          : 1) *
      (sniper.speed > 1 ? 0.55 : 1) *
      Math.min(1, 0.4 + this.sinceAlarm / 20);
    const muzzle = actor.muzzle();
    let landed = 0;
    const paths: THREE.Vector3[] = [];
    for (let i = 0; i < 3; i++) {
      const hit = Math.random() < chance;
      const target = sniper.eye.clone();
      target.y -= 0.2;
      if (!hit)
        target.add(
          new THREE.Vector3()
            .randomDirection()
            .multiplyScalar(0.6 + distance / 90),
        );
      else landed++;
      paths.push(target);
    }
    this.events.gunfire(muzzle, landed, this.rules.damage, paths);
  }

  /** An unhurried walk about home. */
  private stroll(actor: Actor, dt: number, speed: number, range: number) {
    if (actor.follow(dt, speed * actor.pace * actor.limp, this.nav)) return;
    actor.idle -= dt;
    if (actor.partner && !actor.partner.dead && actor.idle > 0) {
      actor.turnTo(actor.partner.position, dt);
      return;
    }
    if (actor.idle > 0 || range === 0) {
      // Someone on watch sweeps slowly from side to side.
      if (range === 0)
        actor.heading += Math.sin(this.clock * 0.25 + actor.home.x) * 0.3 * dt;
      return;
    }
    const to = this.nav.randomPointNear(actor.home, range);
    if (!to || !this.route(actor, to)) return;
    actor.partner = null;
    actor.idle = 4 + Math.random() * 14;
    // Now and then they squat down where they are instead.
    actor.resting = false;
    if (Math.random() < 0.2) {
      actor.route = [];
      actor.resting = true;
    }
  }

  // ---- Civilians ----

  private panic(actor: Actor) {
    if (actor.suspicion > 0 || actor.kind !== "civilian") return;
    actor.suspicion = 1;
    actor.resting = false;
    actor.partner = null;
    actor.route = [];
    actor.repath = Math.random() * 1.2;
    actor.hidden = false;
  }

  private updateCivilian(actor: Actor, dt: number) {
    actor.speed = 0;
    if (actor.suspicion === 0) {
      this.stroll(actor, dt, 1, 8);
      return;
    }
    actor.repath -= dt;
    if (!actor.hidden) {
      if (actor.route.length === 0 && actor.repath <= 0) {
        // The nearest hiding place, spread about so they do not all pile up.
        const spots = this.level.hides;
        const hide = [...spots].sort(
          (a, b) => a.distanceTo(actor.position) - b.distanceTo(actor.position),
        )[this.actors.indexOf(actor) % 3];
        if (this.route(actor, hide)) {
          actor.home.copy(hide);
          actor.repath = 4;
        }
      }
      actor.follow(dt, 3.8 * actor.pace * actor.limp, this.nav);
      if (
        Math.hypot(
          actor.home.x - actor.position.x,
          actor.home.z - actor.position.z,
        ) < 1.2
      )
        actor.hidden = true;
      return;
    }
    actor.crouching = actor.cowering = true;
  }

  update(dt: number, sniper: Sniper) {
    this.clock += dt;
    this.plans = 2;
    for (const actor of this.actors) {
      if (!actor.dead) {
        if (actor.kind === "goon") this.updateGoon(actor, dt, sniper);
        else this.updateCivilian(actor, dt);
      }
      actor.animate(dt);
    }
    this.spreadOut(dt);
    if (!this.raided) return;

    this.sinceAlarm += dt;
    this.sinceSiren += dt;
    if (this.sinceSiren > 6) {
      this.sinceSiren = 0;
      this.events.siren();
    }
    if (this.wave < WAVES.length && this.sinceAlarm > WAVES[this.wave]) {
      const size = this.rules.backup[this.wave++];
      const gate =
        this.level.gates[Math.floor(Math.random() * this.level.gates.length)];
      for (let i = 0; i < size; i++)
        this.add("goon", this.near(gate, 4)).suspicion = 60;
      this.events.announce(
        "BACKUP ARRIVING",
        `${size} more goons have driven in.`,
      );
    }
  }

  /** Eases apart any who have ended up standing inside one another. */
  private spreadOut(dt: number) {
    const people = this.actors.filter((a) => !a.dead && a.home.y < 2);
    for (let i = 0; i < people.length; i++) {
      for (let j = i + 1; j < people.length; j++) {
        const a = people[i].position;
        const b = people[j].position;
        if (Math.abs(a.y - b.y) > 1) continue;
        let x = b.x - a.x;
        let z = b.z - a.z;
        let gap = Math.hypot(x, z);
        if (gap >= ELBOW_ROOM) continue;
        // Exactly on top of each other: any direction will do.
        if (gap < 0.01) [x, z, gap] = [1, 0, 1];
        const push = Math.min((ELBOW_ROOM - gap) / 2, dt) / gap;
        if (this.nav.isFree(a.x - x * push, a.y, a.z - z * push))
          a.set(a.x - x * push, a.y, a.z - z * push);
        if (this.nav.isFree(b.x + x * push, b.y, b.z + z * push))
          b.set(b.x + x * push, b.y, b.z + z * push);
      }
    }
  }

  get alarm() {
    return this.raided;
  }

  dispose() {
    for (const actor of this.actors) actor.dispose();
    this.actors.length = 0;
    this.wardrobe.dispose();
  }
}
