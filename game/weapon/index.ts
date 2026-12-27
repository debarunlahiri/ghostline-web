import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { WeaponId } from "../arsenal";
import { FLASH_SECONDS, buildFlash, buildSmoke } from "./effects";
import { buildModels } from "./models";
import { buildCounter, buildHand, buildPlate } from "./parts";
import type { Model } from "./types";

export const MELEE_SECONDS = 0.4;
export const TOSS_SECONDS = 0.55;

/**
 * The plate going into the vest, as [progress, x, y, z, pitch, yaw, roll]:
 * up from the left, shown, lifted a little, then slammed down.
 */
const PLATE_PATH = [
  [0, -0.3, -0.46, -0.42, -0.2, 0.9, 0.7],
  [0.26, -0.09, -0.09, -0.47, -0.15, 0.3, 0.12],
  [0.48, -0.05, -0.075, -0.46, -0.45, 0.08, 0],
  [0.6, -0.04, -0.035, -0.49, -0.6, 0, -0.04],
  [0.76, -0.03, -0.3, -0.36, -1.15, 0, 0],
  [1, -0.03, -0.3, -0.36, -1.15, 0, 0],
];
/** When the plate seats, and is out of sight inside the vest. */
const PLATE_SEATS = 0.76;

function buildSuppressor() {
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.031, 0.031, 0.28, 20),
    new THREE.MeshStandardMaterial({
      color: 0x17181b,
      metalness: 0.6,
      roughness: 0.5,
    }),
  );
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.022, -1.03);
  tube.visible = false;
  return tube;
}

/**
 * First-person weapons. They live in their own scene and camera and are drawn
 * over the world after a depth clear, so they never clip into walls.
 */
export class Weapon {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.01, 10);

  private readonly root = new THREE.Group();
  private readonly models: Record<WeaponId, Model>;
  private current: Model;
  /** The tube on the sniper's muzzle, fitted only in sniper mode. */
  private readonly can = buildSuppressor();
  private suppressed = false;
  private readonly flash = buildFlash();
  private readonly smoke = buildSmoke();
  private flashSize = 1;
  private reloadPose = 0;
  private lastReload = 0;
  /** The ammo counter shown on whichever gun is held. */
  private readonly counter = buildCounter();
  private readonly flashLight = new THREE.PointLight(0xffa844, 0, 3);
  private flashTime = 0;
  private cycleTime = 0;
  private kick = 0;
  private bobPhase = 0;
  private adsAmount = 0;
  private sprintAmount = 0;
  /** How the body is moving, smoothed, so the gun lags and settles. */
  private drift = { side: 0, ahead: 0, rise: 0, low: 0 };
  private breath = 0;
  private swayX = 0;
  private swayY = 0;
  private meleeTime = 0;
  private tossTime = 0;
  /** Bare hands for vaults, climbs and throws. */
  private readonly handL = buildHand(1);
  private readonly handR = buildHand(-1);
  private readonly armourPlate = buildPlate();
  private plateAmount = 0;
  /** 0..1 as the plate strikes home. */
  private plateJolt = 0;
  private traversalAmount = 0;
  private wallTilt = 0;
  private readonly environment: THREE.WebGLRenderTarget;

  constructor(renderer: THREE.WebGLRenderer) {
    // Metal only looks like metal when it has something to reflect. This is
    // rendered once, up front.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.45;

    this.models = buildModels();
    for (const model of Object.values(this.models)) {
      model.group.visible = false;
      this.root.add(model.group);
    }
    this.current = this.models.rifle;
    this.current.group.visible = true;
    this.models.sniper.group.add(this.can);

    this.root.add(this.flash.group, this.flashLight, this.counter.mesh);
    this.scene.add(this.smoke.group);
    this.placeFlash();

    this.handL.visible = this.handR.visible = false;
    this.armourPlate.visible = false;
    this.scene.add(this.root, this.handL, this.handR, this.armourPlate);
    this.scene.add(new THREE.HemisphereLight(0xffcfc0, 0x20202c, 1));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(-1, 2, 1);
    this.scene.add(key);
  }

  dispose() {
    this.environment.dispose();
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    // A narrow screen gets a wider view, so the gun stays in frame.
    const narrow = Math.max(1, 1.5 / aspect);
    this.camera.fov = Math.min(
      80,
      (Math.atan(Math.tan((55 * Math.PI) / 360) * narrow) * 360) / Math.PI,
    );
    this.camera.updateProjectionMatrix();
  }

  /**
   * Where the muzzle of the held gun is drawn, from -1 to 1 across and up the
   * screen. The gun has a camera of its own, so the world has to ask.
   */
  muzzleOnScreen() {
    this.root.updateMatrixWorld();
    this.camera.updateMatrixWorld();
    return this.root
      .localToWorld(this.flash.group.position.clone())
      .project(this.camera);
  }

  /** Fits or removes the sniper rifle's suppressor, which hides its flash. */
  suppress(on: boolean) {
    this.suppressed = this.can.visible = on;
    this.fitCan();
  }

  /** Screws the tube onto whichever muzzle is in hand. */
  private fitCan() {
    if (!this.suppressed) return;
    const { group, bore, muzzle } = this.current;
    group.add(this.can);
    this.can.position.set(0, bore, muzzle - 0.13);
  }

  equip(id: WeaponId) {
    this.current.group.visible = false;
    this.current = this.models[id];
    this.current.group.visible = true;
    this.current.action.position.z = 0;
    this.current.mag.position.set(0, 0, 0);
    this.current.support.position.set(0, 0, 0);
    this.current.mag.visible = !this.current.shells;
    this.reloadPose = 0;
    this.lastReload = 0;
    this.cycleTime = 0;
    this.flashTime = 0;
    this.placeFlash();
  }

  fire() {
    this.kick = this.current.kick;
    this.cycleTime = this.current.actionTime + this.current.actionDelay;
    this.flashTime = this.suppressed ? 0 : FLASH_SECONDS;
    this.flashSize = this.current.flash * (0.85 + Math.random() * 0.35);
    this.flash.shape(this.current.tongue * (0.75 + Math.random() * 0.5));
    this.smoke.fired(this.current.flash);
  }

  /** Turns a rotary gun's barrels; amount is how near full speed, 0 to 1. */
  spin(dt: number, amount: number) {
    const rotor = this.current.rotor;
    if (rotor) rotor.rotation.z -= amount * amount * dt * 38;
  }

  melee() {
    this.meleeTime = MELEE_SECONDS;
  }

  toss() {
    this.tossTime = TOSS_SECONDS;
  }

  reset() {
    this.smoke.clear();
    this.plateAmount = this.plateJolt = 0;
    this.armourPlate.visible = false;
    this.meleeTime = this.tossTime = this.traversalAmount = this.wallTilt = 0;
  }

  /**
   * Animates the hands through a vault, climb or roll. progress runs 0..1;
   * wall is -1 or 1 while wall running.
   */
  parkour(
    dt: number,
    kind: "vault" | "climb" | "roll" | null,
    progress: number,
    wall: number,
  ) {
    this.traversalAmount = THREE.MathUtils.damp(
      this.traversalAmount,
      kind ? 1 : 0,
      kind ? 22 : 11,
      dt,
    );
    this.wallTilt = THREE.MathUtils.damp(this.wallTilt, wall, 8, dt);
    this.meleeTime = Math.max(0, this.meleeTime - dt);
    this.tossTime = Math.max(0, this.tossTime - dt);
    const { lerp, smoothstep } = THREE.MathUtils;
    const reach = Math.sin(Math.min(1, progress * 1.15) * Math.PI);

    this.handL.visible = this.handR.visible = false;
    if (kind === "climb") {
      // Both hands grab the lip, then push it down and out of view.
      const push = smoothstep(progress, 0.3, 0.85);
      for (const [hand, side] of [
        [this.handL, -1],
        [this.handR, 1],
      ] as const) {
        hand.visible = true;
        hand.position.set(
          side * 0.2,
          lerp(-0.5, lerp(-0.12, -0.55, push), reach),
          -0.5 - push * 0.05,
        );
        hand.rotation.set(lerp(0.5, -0.5, push), 0, -side * 0.12);
      }
    } else if (kind === "vault") {
      // The left hand plants and takes the weight.
      this.handL.visible = true;
      this.handL.position.set(
        -0.24 - reach * 0.04,
        -0.55 + reach * 0.3,
        -0.48 + progress * 0.14,
      );
      this.handL.rotation.set(-0.3 + progress * 0.5, 0.15, 0.1);
    }

    if (this.tossTime > 0) {
      const t = 1 - this.tossTime / TOSS_SECONDS;
      this.handL.visible = true;
      // Up from below, cocked back, then whipped forward.
      const forward = smoothstep(t, 0.3, 0.6);
      const drop = smoothstep(t, 0.65, 1);
      this.handL.position.set(
        -0.28 + forward * 0.2,
        lerp(-0.45, -0.02, smoothstep(t, 0, 0.3)) - drop * 0.45,
        -0.4 - forward * 0.3,
      );
      this.handL.rotation.set(lerp(0.7, -0.9, forward), 0, 0.2);
    }
  }

  /**
   * The free hand brings a plate up and slams it into the vest while the gun is
   * held aside. progress runs 0..1, and is 0 when no plate is going in. Call
   * after parkour, which puts the hands away.
   */
  plate(dt: number, progress: number) {
    const going = progress > 0;
    this.plateAmount = THREE.MathUtils.damp(
      this.plateAmount,
      going ? 1 : 0,
      going ? 14 : 10,
      dt,
    );
    this.armourPlate.visible = going && progress < PLATE_SEATS;
    this.plateJolt = 0;
    if (!going) return;
    const { lerp, smoothstep } = THREE.MathUtils;
    const next = PLATE_PATH.findIndex(([at]) => at >= progress);
    const from = PLATE_PATH[Math.max(0, next - 1)];
    const to = PLATE_PATH[Math.max(0, next)];
    let t = smoothstep(progress, from[0], to[0]);
    // The slam gathers speed and stops dead.
    if (to[0] === PLATE_SEATS)
      t = ((progress - from[0]) / (to[0] - from[0])) ** 2;
    const [x, y, z, pitch, yaw, roll] = [1, 2, 3, 4, 5, 6].map((i) =>
      lerp(from[i], to[i], t),
    );
    this.armourPlate.position.set(x, y, z);
    this.armourPlate.rotation.set(pitch, yaw, roll);

    if (progress > PLATE_SEATS)
      this.plateJolt = Math.sin(
        Math.min(1, (progress - PLATE_SEATS) / 0.14) * Math.PI,
      );
    // The hand grips the left edge, and drops away once the plate is home.
    const leave = smoothstep(progress, 0.86, 1);
    this.handL.visible = true;
    this.handL.position
      .set(-0.095, -0.045, 0.02)
      .applyEuler(this.armourPlate.rotation)
      .add(this.armourPlate.position);
    this.handL.position.x -= leave * 0.18;
    this.handL.position.y += this.plateJolt * 0.02 - leave * 0.25;
    this.handL.rotation.set(0.45 + pitch * 0.3, yaw - 0.55, roll + 1.25);
  }

  /** Feed raw mouse deltas for weapon sway. */
  sway(dx: number, dy: number) {
    this.swayX = THREE.MathUtils.clamp(
      this.swayX - dx * 0.00008,
      -0.025,
      0.025,
    );
    this.swayY = THREE.MathUtils.clamp(
      this.swayY + dy * 0.00008,
      -0.025,
      0.025,
    );
  }

  /**
   * tilt rolls the gun with leaning and sliding, in radians.
   * reload and draw run 0..1 (draw is 1 once raised).
   * dip: how far the landing spring has pushed the view down, in metres.
   */
  update(
    dt: number,
    speed: number,
    grounded: boolean,
    ads: boolean,
    reload: number,
    draw: number,
    dip: number,
    tilt: number,
    sprint: boolean,
    /**
     * Metres a second to the right, ahead and up, and how low the stance is:
     * 0 standing, 1 crouched or prone.
     */
    body: {
      side: number;
      ahead: number;
      rise: number;
      low: number;
      /** The footstep cycle the view bobs to; π is one step. */
      stride: number;
    },
  ) {
    const model = this.current;
    this.adsAmount = THREE.MathUtils.damp(this.adsAmount, ads ? 1 : 0, 16, dt);
    this.kick = THREE.MathUtils.damp(this.kick, 0, 14, dt);
    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 10, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 10, dt);
    this.sprintAmount = THREE.MathUtils.damp(
      this.sprintAmount,
      sprint && reload === 0 ? 1 : 0,
      13,
      dt,
    );
    const run = this.sprintAmount;
    const { drift } = this;
    for (const key of ["side", "ahead", "rise", "low"] as const)
      drift[key] = THREE.MathUtils.damp(drift[key], body[key], 9, dt);
    const { clamp } = THREE.MathUtils;
    // Aiming braces the gun, so it gives far less.
    const loose = 1 - this.adsAmount * 0.85;
    const side = clamp(drift.side / 6, -1, 1) * loose;
    const ahead = clamp(drift.ahead / 6, -1, 1) * loose;
    const rise = clamp(drift.rise / 7, -1, 1) * loose;
    const low = drift.low * (1 - this.adsAmount);
    this.breath += dt * 1.7;
    const still = Math.max(0, 1 - speed) * loose;
    const breathing = Math.sin(this.breath) * 0.0025 * still;
    if (grounded) this.bobPhase = body.stride;

    const hip = 1 - this.adsAmount;
    const bob = Math.min(speed / 5, 1) * (0.2 + 0.8 * hip) * (1 + run * 1.4);
    // The gun is brought in and canted over to reload, and rises from below
    // when drawn.
    const seat = this.animateReload(dt, reload);
    const cant = this.reloadPose;
    const stowed = 1 - draw;

    this.root.position.set(
      THREE.MathUtils.lerp(model.hip.x, 0, this.adsAmount) +
        Math.cos(this.bobPhase) * 0.012 * bob +
        this.swayX -
        side * 0.022 -
        low * 0.02 -
        run * 0.05 -
        cant * 0.07,
      THREE.MathUtils.lerp(model.hip.y, -model.sight, this.adsAmount) +
        Math.sin(this.bobPhase) ** 2 * 0.012 * bob +
        this.swayY +
        cant * 0.1 +
        seat * 0.014 -
        stowed * 0.3 -
        run * 0.045 +
        dip * 0.25 +
        breathing -
        // It trails behind a jump and floats up in a fall.
        rise * 0.035 -
        low * 0.012,
      THREE.MathUtils.lerp(model.hip.z, model.adsZ, this.adsAmount) +
        this.kick * 0.035 +
        // Pulled in going forward, pushed out backing away.
        ahead * 0.022 -
        cant * 0.06,
    );
    this.root.rotation.set(
      this.kick * 0.045 +
        cant * 0.16 +
        seat * 0.05 -
        stowed * 0.9 -
        run * 0.2 +
        rise * 0.09 +
        Math.sin(this.bobPhase * 2) * 0.012 * bob,
      0.045 * hip + run * 0.65 + cant * 0.1 + side * 0.035,
      tilt +
        run * 0.2 +
        this.wallTilt * 0.12 -
        cant * 0.42 -
        // Rolls into a strafe, and cants a little when low.
        side * 0.09 +
        low * 0.08 +
        Math.cos(this.bobPhase) * 0.02 * bob,
    );
    // Stow the gun while the hands are busy.
    const busy = this.traversalAmount;
    this.root.position.x += busy * 0.08;
    this.root.position.y -= busy * 0.45;
    this.root.rotation.x -= busy * 0.8;
    // Held out of the way in one hand while a plate goes in.
    const aside = this.plateAmount;
    this.root.position.x += aside * 0.07;
    this.root.position.y -= aside * 0.08 + this.plateJolt * 0.035;
    this.root.rotation.x -= aside * 0.2 + this.plateJolt * 0.08;
    this.root.rotation.y += aside * 0.45;
    this.root.rotation.z += aside * 0.55;
    if (this.tossTime > 0) {
      const away = Math.sin((1 - this.tossTime / TOSS_SECONDS) * Math.PI);
      this.root.position.x += away * 0.09;
      this.root.rotation.z -= away * 0.3;
    }
    if (this.meleeTime > 0) {
      // Wind back a touch, then drive the gun forward and across.
      const t = 1 - this.meleeTime / MELEE_SECONDS;
      const strike =
        t < 0.2
          ? -t * 1.5
          : Math.sin(((t - 0.2) / 0.8) * Math.PI) - 0.3 * (1 - (t - 0.2) / 0.8);
      this.root.position.x -= strike * 0.14;
      this.root.position.z -= strike * 0.2;
      this.root.rotation.y += strike * 0.9;
      this.root.rotation.z += strike * 0.5;
    }
    if (model.reticle)
      model.reticle.opacity =
        this.adsAmount * (model.reticle.userData.strength ?? 1);
    // Down the sights the counter would sit in the way; the HUD shows it too.
    this.counter.mesh.visible = this.adsAmount < 0.5;

    this.flashTime = Math.max(0, this.flashTime - dt);
    const heat = this.flashTime / FLASH_SECONDS;
    // Aiming puts the muzzle close under the sights, so keep it smaller there.
    this.flash.light(
      heat,
      this.flashSize * (1 - this.adsAmount * 0.35),
      this.adsAmount,
    );
    this.flashLight.intensity = heat * 4.5 * this.flashSize;
    this.root.updateMatrixWorld();
    this.smoke.update(
      dt,
      this.root.localToWorld(this.flash.group.position.clone()),
    );
  }

  /**
   * Moves the left hand, magazine and action through a reload. Returns the jolt
   * of the fresh magazine seating, 0 to 1.
   */
  private animateReload(dt: number, reload: number) {
    const model = this.current;
    const { smoothstep, clamp, damp } = THREE.MathUtils;
    const pulse = (from: number, to: number) =>
      Math.sin(clamp((reload - from) / (to - from), 0, 1) * Math.PI);
    const between = (from: number, to: number) => smoothstep(reload, from, to);
    const hand = new THREE.Vector3();
    const mag = new THREE.Vector3();
    let rack = 0;
    let seat = 0;

    if (reload > 0 && model.shells) {
      // Bring a shell up to the port, push it home, and drop back for another.
      const low = 1 - between(0, 0.5) + between(0.8, 1);
      mag.set(-0.07, -0.2, 0.06).multiplyScalar(low);
      mag.z -= (between(0.55, 0.75) - between(0.75, 0.95)) * 0.05;
      hand.copy(model.reach).add(mag);
      model.mag.visible = reload < 0.76;
    } else if (reload > 0) {
      // Reach for the magazine, strip it, seat a fresh one and rack.
      const pulled = between(0.14, 0.34) - between(0.42, 0.58);
      mag.set(-0.04, -0.24, 0.03).multiplyScalar(pulled);
      hand
        .copy(model.reach)
        .multiplyScalar(between(0.01, 0.14) - between(0.64, 0.78))
        .add(mag);
      model.mag.visible = reload < 0.34 || reload > 0.42;
      seat = pulse(0.56, 0.68);
      rack = model.locksBack
        ? (between(0.04, 0.1) - between(0.8, 0.85)) * model.actionTravel
        : pulse(0.78, 0.94) * Math.max(model.actionTravel, 0.05);
    } else {
      model.mag.visible = !model.shells;
    }

    // A shotgun is pumped once the last shell is in.
    if (
      model.shells &&
      reload === 0 &&
      this.lastReload > 0.9 &&
      this.cycleTime === 0
    )
      this.cycleTime = model.actionTime;
    this.lastReload = reload;
    this.reloadPose = damp(this.reloadPose, reload > 0 ? 1 : 0, 12, dt);

    hand.y -= this.plateAmount * 0.6;

    // Easing toward the targets also covers a reload that is cut short.
    const ease = 1 - Math.exp(-32 * dt);
    model.support.position.lerp(hand, ease);
    // A shell is small and reappears each time, so it is placed, not eased.
    if (model.shells) model.mag.position.copy(mag);
    else model.mag.position.lerp(mag, ease);

    this.cycleTime = Math.max(0, this.cycleTime - dt);
    const cycling = this.cycleTime > 0 && this.cycleTime < model.actionTime;
    const cycle = cycling
      ? Math.sin((1 - this.cycleTime / model.actionTime) * Math.PI) *
        model.actionTravel
      : 0;
    model.action.position.z = Math.max(cycle, rack);
    // The hand on a pump rides along with it.
    if (model.shells && reload === 0) model.support.position.z += cycle;
    return seat;
  }

  /** Puts the rounds left in the magazine on the gun. */
  ammo(count: number, mag: number, reloading: boolean) {
    this.counter.show(
      reloading ? "--" : String(count),
      reloading || count <= mag * 0.25,
    );
  }

  private placeFlash() {
    this.counter.mesh.position.copy(this.current.readout);
    this.flash.group.position.set(0, this.current.bore, this.current.muzzle);
    this.flashLight.position.copy(this.flash.group.position);
  }
}
