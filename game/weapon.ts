import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { WeaponId } from "./arsenal";
import { mergeByMaterial } from "./merge";

interface Model {
  group: THREE.Group;
  /** Muzzle position along -z. */
  muzzle: number;
  /** Height of the sight line, so aiming can centre it. */
  sight: number;
  hip: THREE.Vector3;
  adsZ: number;
  /** Slide, pump or bolt that cycles after a shot. */
  action: THREE.Group;
  actionTravel: number;
  actionDelay: number;
  actionTime: number;
  kick: number;
  reticle: THREE.MeshBasicMaterial | null;
  /** Where the ammo counter sits, on the side facing the player. */
  readout: THREE.Vector3;
  /** The left hand and the magazine (or shell), moved while reloading. */
  support: THREE.Group;
  mag: THREE.Group;
  /** How far the left hand travels from its grip to reach the magazine. */
  reach: THREE.Vector3;
  /** Loads one shell at a time and is pumped by the left hand. */
  shells?: boolean;
  /** The slide stays back until the reload is finished. */
  locksBack?: boolean;
  /** Size of the muzzle flash, length of its flame and height of the bore. */
  flash: number;
  tongue: number;
  bore: number;
  /** Barrel cluster that turns, on a rotary gun. */
  rotor?: THREE.Group;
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
  private swayX = 0;
  private swayY = 0;
  private meleeTime = 0;
  private tossTime = 0;
  /** Bare hands for vaults, climbs and throws. */
  private readonly handL = buildHand(1);
  private readonly handR = buildHand(-1);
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

    this.root.add(this.flash.group, this.flashLight, this.counter.mesh);
    this.scene.add(this.smoke.group);
    this.placeFlash();

    this.handL.visible = this.handR.visible = false;
    this.scene.add(this.root, this.handL, this.handR);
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
    this.flashTime = FLASH_SECONDS;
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
    if (grounded) this.bobPhase += dt * speed * 2.1;

    const hip = 1 - this.adsAmount;
    const bob = Math.min(speed / 5, 1) * (0.2 + 0.8 * hip) * (1 + run * 1.4);
    // The gun is brought in and canted over to reload, and rises from below
    // when drawn.
    const seat = this.animateReload(dt, reload);
    const cant = this.reloadPose;
    const stowed = 1 - draw;

    this.root.position.set(
      THREE.MathUtils.lerp(model.hip.x, 0, this.adsAmount) +
        Math.cos(this.bobPhase) * 0.008 * bob +
        this.swayX -
        run * 0.05 -
        cant * 0.07,
      THREE.MathUtils.lerp(model.hip.y, -model.sight, this.adsAmount) +
        Math.abs(Math.sin(this.bobPhase)) * 0.01 * bob +
        this.swayY +
        cant * 0.1 +
        seat * 0.014 -
        stowed * 0.3 -
        run * 0.045 +
        dip * 0.25,
      THREE.MathUtils.lerp(model.hip.z, model.adsZ, this.adsAmount) +
        this.kick * 0.035 -
        cant * 0.06,
    );
    this.root.rotation.set(
      this.kick * 0.045 + cant * 0.16 + seat * 0.05 - stowed * 0.9 - run * 0.2,
      0.045 * hip + run * 0.65 + cant * 0.1,
      tilt + run * 0.2 + this.wallTilt * 0.12 - cant * 0.42,
    );
    // Stow the gun while the hands are busy.
    const busy = this.traversalAmount;
    this.root.position.x += busy * 0.08;
    this.root.position.y -= busy * 0.45;
    this.root.rotation.x -= busy * 0.8;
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
    if (model.reticle) model.reticle.opacity = this.adsAmount;

    this.flashTime = Math.max(0, this.flashTime - dt);
    const heat = this.flashTime / FLASH_SECONDS;
    // Aiming puts the muzzle close under the sights, so keep it smaller there.
    this.flash.light(heat, this.flashSize * (1 - this.adsAmount * 0.35));
    this.flashLight.intensity = heat * 3.5 * this.flashSize;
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

export const MELEE_SECONDS = 0.4;
export const TOSS_SECONDS = 0.55;

const FLASH_SECONDS = 0.055;

/** A soft round dot that fades from its centre, for glows and smoke. */
function glowTexture(inner: string, outer: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const fill = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  fill.addColorStop(0, inner);
  fill.addColorStop(0.45, outer);
  fill.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A hot core, a spiked star and two crossed tongues of flame. */
function buildFlash() {
  const material = (color: number, map?: THREE.Texture) =>
    new THREE.MeshBasicMaterial({
      color,
      map: map ?? null,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
  const glow = glowTexture(
    "rgba(255, 250, 225, 1)",
    "rgba(255, 150, 40, 0.55)",
  );
  const core = material(0xffffff, glow);
  const spikes = material(0xffa23a);
  const flame = material(0xffc060, glow);

  const group = new THREE.Group();
  const points = Array.from({ length: 14 }, (_, i) => {
    const radius = i % 2 ? 0.018 : i % 4 ? 0.06 : 0.09;
    const angle = (i * Math.PI) / 7;
    return new THREE.Vector2(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
    );
  });
  const star = new THREE.Mesh(
    new THREE.ShapeGeometry(new THREE.Shape(points)),
    spikes,
  );
  const heart = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), core);
  heart.position.z = 0.004;

  const tongues = new THREE.Group();
  for (const roll of [0, Math.PI / 2]) {
    const plane = new THREE.PlaneGeometry(0.07, 0.24);
    plane.rotateX(-Math.PI / 2);
    plane.translate(0, 0, -0.09);
    const tongue = new THREE.Mesh(plane, flame);
    tongue.rotation.z = roll;
    tongues.add(tongue);
  }
  group.add(star, heart, tongues);
  group.visible = false;

  return {
    group,
    /** Gives each shot its own look. */
    shape(length: number) {
      star.rotation.z = Math.random() * Math.PI * 2;
      tongues.rotation.z = Math.random() * Math.PI;
      tongues.scale.set(1, 1, length);
    },
    /** `heat` runs from 1 at the shot to 0. */
    light(heat: number, size: number) {
      group.visible = heat > 0;
      group.scale.setScalar(size * (1.25 - heat * 0.35));
      core.opacity = Math.sqrt(heat);
      spikes.opacity = heat;
      flame.opacity = Math.sqrt(heat) * 0.85;
    },
  };
}

/** Wisps that curl off a barrel which has been working hard. */
function buildSmoke() {
  const texture = glowTexture(
    "rgba(210, 205, 200, 0.9)",
    "rgba(170, 165, 160, 0.4)",
  );
  const group = new THREE.Group();
  const wisps = Array.from({ length: 16 }, () => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      }),
    );
    sprite.visible = false;
    group.add(sprite);
    return { sprite, age: 1, drift: 0 };
  });
  let heat = 0;
  let since = 1;
  let wait = 0;

  return {
    group,
    fired(size: number) {
      heat = Math.min(1.5, heat + size * 0.11);
      since = 0;
    },
    clear() {
      heat = 0;
      for (const wisp of wisps) {
        wisp.age = 1;
        wisp.sprite.visible = false;
      }
    },
    update(dt: number, muzzle: THREE.Vector3) {
      since += dt;
      wait -= dt;
      heat = Math.max(0, heat - dt * 0.45);
      // Held back while firing, when the flash would hide it anyway.
      if (heat > 0.25 && since > 0.09 && wait <= 0) {
        const free = wisps.find((wisp) => wisp.age >= 1);
        if (free) {
          free.age = 0;
          free.drift = (Math.random() - 0.5) * 0.05;
          free.sprite.position.copy(muzzle);
          wait = 0.07;
        }
      }
      for (const wisp of wisps) {
        if (wisp.age >= 1) continue;
        wisp.age += dt * 1.3;
        const { sprite, age } = wisp;
        sprite.visible = age < 1;
        sprite.position.x += wisp.drift * dt;
        sprite.position.y += 0.09 * dt;
        sprite.scale.setScalar(0.02 + age * 0.09);
        sprite.material.opacity =
          0.32 * Math.max(0, 1 - age) * Math.min(1, age * 6);
      }
    },
  };
}

/** A small lit screen that only redraws when its number changes. */
function buildCounter() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 72;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Drawn over the gun, so no part of a model can hide it.
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.058, 0.033), material);
  mesh.rotation.y = 0.2;
  mesh.renderOrder = 2;

  let shown = "";
  const show = (text: string, low: boolean) => {
    if (shown === `${text}${low}`) return;
    shown = `${text}${low}`;
    const colour = low ? "#ff5a4d" : "#5dffb0";
    ctx.clearRect(0, 0, 128, 72);
    ctx.fillStyle = "rgba(6, 12, 16, 0.85)";
    ctx.fillRect(0, 0, 128, 72);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 68);
    ctx.fillStyle = colour;
    ctx.font = "bold 52px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 39);
    texture.needsUpdate = true;
  };
  return { mesh, show };
}

/** A gloved hand and sleeve, fingers pointing away from the camera. */
function buildHand(side: number) {
  const group = new THREE.Group();
  const glove = new THREE.MeshStandardMaterial({
    color: 0x1d1f24,
    roughness: 0.88,
  });
  const sleeve = new THREE.MeshStandardMaterial({
    color: 0x3c4133,
    roughness: 0.95,
  });
  const part = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    group.add(mesh);
  };
  part(new THREE.BoxGeometry(0.085, 0.035, 0.095), glove, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    part(
      new THREE.CapsuleGeometry(0.0095, 0.055, 3, 8),
      glove,
      (i - 1.5) * 0.022,
      -0.006,
      -0.082,
      Math.PI / 2 - 0.2,
    );
  }
  part(
    new THREE.CapsuleGeometry(0.012, 0.045, 3, 8),
    glove,
    side * 0.052,
    -0.006,
    -0.02,
    Math.PI / 2,
  );
  part(
    new THREE.CylinderGeometry(0.036, 0.058, 0.34, 12),
    sleeve,
    side * -0.02,
    -0.04,
    0.21,
    Math.PI / 2 + 0.22,
  );
  return group;
}

/** A side-view point: [z, y]. Negative z is toward the muzzle. */
type Point = [number, number];

function paintedTexture(
  draw: (ctx: CanvasRenderingContext2D) => void,
  repeat: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(repeat);
  return texture;
}

function woodTexture() {
  return paintedTexture((ctx) => {
    ctx.fillStyle = "#6b4226";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle =
        Math.random() < 0.5 ? "rgba(40,20,8,0.45)" : "rgba(160,105,60,0.35)";
      ctx.lineWidth = 0.5 + Math.random() * 2;
      const y = Math.random() * 128;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        40,
        y + Math.random() * 8 - 4,
        90,
        y + Math.random() * 8 - 4,
        128,
        y,
      );
      ctx.stroke();
    }
  }, 6);
}

function camoTexture() {
  return paintedTexture((ctx) => {
    ctx.fillStyle = "#3c4133";
    ctx.fillRect(0, 0, 128, 128);
    for (const colour of ["#565a43", "#2a2d25", "#6a634a"]) {
      ctx.fillStyle = colour;
      for (let i = 0; i < 22; i++) {
        ctx.beginPath();
        ctx.ellipse(
          Math.random() * 128,
          Math.random() * 128,
          4 + Math.random() * 13,
          3 + Math.random() * 7,
          Math.random() * 3,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }, 2);
}

function buildModels(): Record<WeaponId, Model> {
  const std = (
    color: number,
    roughness: number,
    metalness: number,
    map?: THREE.Texture,
  ) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      map: map ?? null,
    });
  const gunmetal = std(0x30343b, 0.38, 0.85);
  const blued = std(0x1a1d23, 0.3, 0.9);
  const steel = std(0x9aa0a8, 0.24, 1);
  const polymer = std(0x17181b, 0.72, 0.05);
  const rubber = std(0x0e0f11, 0.95, 0);
  const tan = std(0x8a7455, 0.62, 0.15);
  const olive = std(0x4a5138, 0.6, 0.2);
  const wood = std(0xffffff, 0.5, 0.05, woodTexture());
  const brass = std(0xc99a45, 0.3, 1);
  const lens = std(0x14304f, 0.06, 1);
  const glove = std(0x1d1f24, 0.88, 0);
  const pad = std(0x2c2f36, 0.6, 0.1);
  const sleeve = std(0xffffff, 0.95, 0, camoTexture());
  const tritium = new THREE.MeshBasicMaterial({
    color: 0x7dff9a,
    toneMapped: false,
  });
  const red = new THREE.MeshBasicMaterial({
    color: 0xff3b2f,
    toneMapped: false,
  });
  const hull = std(0xa3271f, 0.5, 0.1);

  /** Drawing helpers bound to one group; `parent` targets the moving part. */
  const kit = (group: THREE.Group, support = group) => {
    /** Where limbs are drawn: the gun, or the hand that lets go of it. */
    let body = group;
    const add = (mesh: THREE.Mesh, parent: THREE.Group) => {
      parent.add(mesh);
      return mesh;
    };
    const box = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      material: THREE.Material,
      parent = group,
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      return add(mesh, parent);
    };
    /** A solid cut from a side-view outline, with bevelled edges. */
    const profile = (
      points: Point[],
      width: number,
      material: THREE.Material,
      parent = group,
      x = 0,
    ) => {
      const bevel = Math.min(0.006, width * 0.18);
      const shape = new THREE.Shape(
        points.map(([z, y]) => new THREE.Vector2(-z, y)),
      );
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: width - bevel * 2,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelOffset: -bevel,
        bevelSegments: 2,
        curveSegments: 8,
      });
      geometry.translate(0, 0, -(width / 2 - bevel));
      geometry.rotateY(Math.PI / 2);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.x = x;
      return add(mesh, parent);
    };
    /** A cylinder lying along the barrel axis, from z0 to z1. */
    const tube = (
      radius: number,
      z0: number,
      z1: number,
      y: number,
      material: THREE.Material,
      parent = group,
      x = 0,
      endRadius = radius,
    ) => {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(endRadius, radius, Math.abs(z1 - z0), 20),
        material,
      );
      mesh.rotation.x = z1 < z0 ? -Math.PI / 2 : Math.PI / 2;
      mesh.position.set(x, y, (z0 + z1) / 2);
      return add(mesh, parent);
    };
    /** A cross pin or screw head showing on both sides. */
    const pin = (
      y: number,
      z: number,
      width: number,
      radius = 0.006,
      material: THREE.Material = steel,
    ) => {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, width, 12),
        material,
      );
      mesh.rotation.z = Math.PI / 2;
      mesh.position.set(0, y, z);
      return add(mesh, group);
    };
    /** Picatinny rail: a base with evenly spaced teeth. */
    const rail = (y: number, z0: number, z1: number, parent = group) => {
      box(0.022, 0.006, z1 - z0, 0, y, (z0 + z1) / 2, blued, parent);
      for (let z = z0 + 0.006; z < z1 - 0.004; z += 0.018)
        box(0.032, 0.007, 0.01, 0, y + 0.006, z, blued, parent);
    };
    const guard = (z0: number, z1: number, y: number) => {
      profile(
        [
          [z0, y],
          [z1, y],
          [z1, y - 0.042],
          [z1 - 0.008, y - 0.05],
          [z0 + 0.012, y - 0.05],
          [z0, y - 0.038],
          [z0 + 0.008, y - 0.038],
          [z0 + 0.016, y - 0.043],
          [z1 - 0.012, y - 0.043],
          [z1 - 0.007, y - 0.036],
          [z1 - 0.007, y - 0.008],
          [z0, y - 0.008],
        ],
        0.014,
        blued,
      );
      // Trigger blade
      box(
        0.006,
        0.03,
        0.007,
        0,
        y - 0.018,
        (z0 + z1) / 2 + 0.008,
        steel,
      ).rotation.x = 0.35;
    };

    const limb = (
      from: [number, number, number],
      to: [number, number, number],
      radius: number,
      material: THREE.Material,
      endRadius = radius,
    ) => {
      const start = new THREE.Vector3(...from);
      const direction = new THREE.Vector3(...to).sub(start);
      const length = direction.length();
      const geometry =
        endRadius === radius
          ? new THREE.CapsuleGeometry(radius, length, 4, 10)
          : new THREE.CylinderGeometry(endRadius, radius, length, 14);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.copy(start).addScaledVector(direction, 0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.normalize(),
      );
      return add(mesh, body);
    };
    /** A finger or thumb bending through the given joints. */
    const finger = (joints: [number, number, number][], radius: number) => {
      for (let i = 1; i < joints.length; i++)
        limb(joints[i - 1], joints[i], radius * (1 - (i - 1) * 0.1), glove);
    };
    const forearm = (
      wrist: [number, number, number],
      elbow: [number, number, number],
    ) => {
      const along = (t: number) =>
        wrist.map((v, i) => v + (elbow[i] - v) * t) as [number, number, number];
      limb(wrist, along(0.22), 0.031, glove, 0.036);
      limb(along(0.18), along(0.25), 0.042, pad, 0.042);
      limb(along(0.24), elbow, 0.041, sleeve, 0.062);
    };
    /** Right hand wrapped around a pistol grip centred at (y, z). */
    const triggerHand = (y: number, z: number) => {
      limb(
        [0.031, y + 0.012, z + 0.008],
        [0.031, y - 0.03, z + 0.022],
        0.02,
        glove,
      );
      limb(
        [0.012, y - 0.02, z + 0.038],
        [0.028, y - 0.012, z + 0.034],
        0.022,
        glove,
      );
      for (let i = 0; i < 3; i++) {
        const level = y - 0.008 - i * 0.021;
        const depth = z - 0.038 + i * 0.008;
        finger(
          [
            [0.033, level, z - 0.008 + i * 0.008],
            [0.022, level, depth],
            [-0.018, level, depth - 0.002],
            [-0.03, level, depth + 0.02],
          ],
          0.0105,
        );
      }
      // Index finger reaching forward to the trigger, thumb over the far side
      finger(
        [
          [0.033, y + 0.022, z - 0.005],
          [0.028, y + 0.032, z - 0.042],
          [0.008, y + 0.028, z - 0.062],
        ],
        0.0105,
      );
      finger(
        [
          [0.02, y + 0.022, z + 0.035],
          [-0.026, y + 0.03, z + 0.012],
          [-0.03, y + 0.03, z - 0.028],
        ],
        0.012,
      );
      forearm([0.036, y - 0.03, z + 0.045], [0.18, y - 0.23, z + 0.36]);
    };
    /** Left hand cradling a fore-end whose underside is at height y. */
    const supportHand = (y: number, z: number, halfWidth: number) => {
      const out = halfWidth + 0.01;
      body = support;
      limb(
        [-out * 0.7, y - 0.014, z + 0.01],
        [out * 0.45, y - 0.016, z - 0.012],
        0.022,
        glove,
      );
      for (let i = 0; i < 4; i++) {
        const at = z - 0.038 + i * 0.022;
        finger(
          [
            [out * 0.4, y - 0.018, at],
            [out, y + 0.004, at - 0.002],
            [out, y + 0.038, at - 0.004],
          ],
          0.01,
        );
      }
      finger(
        [
          [-out * 0.75, y - 0.008, z + 0.024],
          [-out - 0.002, y + 0.022, z - 0.004],
          [-out, y + 0.038, z - 0.036],
        ],
        0.012,
      );
      forearm([-out - 0.012, y - 0.024, z + 0.035], [-0.3, y - 0.24, z + 0.45]);
      body = group;
    };
    const reticle = (y: number, z: number) => {
      const material = new THREE.MeshBasicMaterial({
        color: 0x5dffb0,
        transparent: true,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.0018, 0.0032, 20),
        material,
      );
      mesh.position.set(0, y, z);
      mesh.renderOrder = 1;
      mesh.userData.keep = true;
      group.add(mesh);
      return material;
    };
    const onSupport = (draw: () => void) => {
      body = support;
      draw();
      body = group;
    };
    return {
      box,
      profile,
      tube,
      pin,
      rail,
      guard,
      triggerHand,
      supportHand,
      forearm,
      limb,
      finger,
      reticle,
      onSupport,
    };
  };

  const model = (
    options: Partial<Model> &
      Pick<
        Model,
        | "group"
        | "muzzle"
        | "sight"
        | "action"
        | "readout"
        | "support"
        | "mag"
        | "reach"
      >,
  ): Model => {
    mergeByMaterial(options.group);
    mergeByMaterial(options.action);
    options.group.add(options.action);
    for (const part of [options.support, options.mag]) {
      mergeByMaterial(part);
      options.group.add(part);
    }
    options.mag.visible = !options.shells;
    if (options.rotor) {
      mergeByMaterial(options.rotor);
      options.group.add(options.rotor);
    }
    return {
      hip: new THREE.Vector3(0.17, -0.2, -0.52),
      adsZ: -0.42,
      actionTravel: 0,
      actionDelay: 0,
      actionTime: 0.08,
      kick: 1,
      flash: 1,
      tongue: 1,
      bore: 0.012,
      reticle: null,
      ...options,
    };
  };

  const rifle = () => {
    const group = new THREE.Group();
    const action = new THREE.Group();
    const support = new THREE.Group();
    const mag = new THREE.Group();
    const {
      box,
      profile,
      tube,
      pin,
      rail,
      guard,
      triggerHand,
      supportHand,
      reticle,
    } = kit(group, support);

    // Upper and lower receiver
    profile(
      [
        [-0.15, 0],
        [-0.15, 0.044],
        [0.15, 0.044],
        [0.17, 0.028],
        [0.17, 0],
      ],
      0.056,
      gunmetal,
    );
    profile(
      [
        [-0.15, 0.002],
        [0.17, 0.002],
        [0.17, -0.028],
        [0.12, -0.046],
        [0.0, -0.046],
        [-0.012, -0.075],
        [-0.095, -0.075],
        [-0.105, -0.04],
        [-0.15, -0.03],
      ],
      0.05,
      blued,
    );
    rail(0.047, -0.14, 0.14);
    // Ejection port, forward assist and controls
    box(0.004, 0.022, 0.075, 0.0285, 0.017, -0.035, rubber);
    box(0.006, 0.016, 0.05, 0.0295, 0.017, -0.02, steel, action);
    tube(0.009, 0.075, 0.105, 0.022, gunmetal, group, 0.031);
    pin(-0.012, -0.125, 0.056);
    pin(-0.012, 0.135, 0.056);
    box(0.006, 0.012, 0.03, -0.028, -0.012, 0.05, steel);
    box(0.012, 0.01, 0.03, 0, 0.04, 0.178, blued, action);

    // Free-float handguard with cooling slots
    profile(
      [
        [-0.46, -0.024],
        [-0.46, 0.022],
        [-0.44, 0.044],
        [-0.15, 0.044],
        [-0.15, -0.032],
        [-0.43, -0.032],
      ],
      0.058,
      gunmetal,
    );
    rail(0.047, -0.445, -0.152);
    for (const side of [-0.0292, 0.0292]) {
      for (let z = -0.41; z <= -0.19; z += 0.052) {
        box(0.002, 0.013, 0.034, side, 0.014, z, rubber);
        box(0.002, 0.009, 0.026, side, -0.015, z, rubber);
      }
    }
    // Barrel, gas block and slotted muzzle brake
    tube(0.012, -0.45, -0.6, 0.008, blued);
    tube(0.017, -0.47, -0.5, 0.01, gunmetal);
    tube(0.018, -0.595, -0.665, 0.008, blued);
    for (const z of [-0.612, -0.63, -0.648])
      box(0.04, 0.008, 0.006, 0, 0.008, z, rubber);

    // Curved, ribbed magazine
    profile(
      [
        [-0.092, -0.07],
        [-0.014, -0.07],
        [-0.02, -0.14],
        [-0.036, -0.195],
        [-0.058, -0.235],
        [-0.128, -0.212],
        [-0.108, -0.17],
        [-0.096, -0.125],
      ],
      0.036,
      gunmetal,
      mag,
    );
    profile(
      [
        [-0.058, -0.235],
        [-0.128, -0.212],
        [-0.134, -0.228],
        [-0.062, -0.252],
      ],
      0.042,
      polymer,
      mag,
    );
    for (const y of [-0.11, -0.14, -0.17])
      box(0.038, 0.005, 0.05, 0, y, -0.062, blued, mag).rotation.x = 0.18;

    guard(0.005, 0.085, -0.044);
    profile(
      [
        [0.075, -0.04],
        [0.135, -0.04],
        [0.172, -0.155],
        [0.165, -0.168],
        [0.112, -0.166],
        [0.098, -0.1],
      ],
      0.04,
      polymer,
    );
    // Buffer tube and adjustable stock
    tube(0.018, 0.165, 0.3, 0.012, blued);
    profile(
      [
        [0.22, 0.036],
        [0.385, 0.03],
        [0.39, -0.095],
        [0.36, -0.1],
        [0.285, -0.045],
        [0.22, -0.02],
      ],
      0.046,
      polymer,
    );
    box(0.05, 0.135, 0.018, 0, -0.032, 0.395, rubber);
    box(0.048, 0.02, 0.06, 0, -0.008, 0.33, rubber);

    // Open holographic sight: window centred at y = 0.13
    profile(
      [
        [-0.025, 0.056],
        [0.105, 0.056],
        [0.105, 0.082],
        [0.07, 0.09],
        [-0.015, 0.09],
        [-0.025, 0.08],
      ],
      0.062,
      blued,
    );
    for (const x of [-0.037, 0.037]) {
      profile(
        [
          [-0.01, 0.084],
          [0.045, 0.084],
          [0.03, 0.163],
          [-0.004, 0.163],
        ],
        0.01,
        blued,
        group,
        x,
      );
    }
    box(0.086, 0.011, 0.038, 0, 0.167, 0.012, blued);
    pin(0.07, 0.01, 0.07, 0.009);
    pin(0.07, 0.07, 0.07, 0.009);
    box(0.008, 0.004, 0.002, -0.014, 0.078, 0.106, red);
    box(0.008, 0.004, 0.002, 0.014, 0.078, 0.106, tritium);

    triggerHand(-0.095, 0.118);
    supportHand(-0.032, -0.29, 0.029);
    return model({
      group,
      action,
      muzzle: -0.68,
      sight: 0.13,
      support,
      mag,
      reach: new THREE.Vector3(0, -0.15, 0.2),
      flash: 1,
      bore: 0.008,
      readout: new THREE.Vector3(-0.056, 0.03, 0.1),
      actionTravel: 0.05,
      reticle: reticle(0.13, 0.015),
    });
  };

  const smg = () => {
    const group = new THREE.Group();
    const action = new THREE.Group();
    const support = new THREE.Group();
    const mag = new THREE.Group();
    const {
      box,
      profile,
      tube,
      pin,
      rail,
      guard,
      triggerHand,
      supportHand,
      reticle,
    } = kit(group, support);

    profile(
      [
        [-0.17, -0.012],
        [-0.17, 0.038],
        [-0.15, 0.056],
        [0.13, 0.056],
        [0.15, 0.03],
        [0.15, -0.012],
      ],
      0.054,
      gunmetal,
    );
    profile(
      [
        [-0.17, -0.01],
        [0.15, -0.01],
        [0.14, -0.045],
        [0.02, -0.045],
        [-0.01, -0.035],
        [-0.11, -0.035],
        [-0.17, -0.025],
      ],
      0.05,
      polymer,
    );
    rail(0.059, -0.14, 0.12);
    box(0.004, 0.018, 0.06, 0.0275, 0.022, -0.02, rubber);
    box(0.014, 0.012, 0.018, 0.034, 0.038, 0.02, steel, action);
    for (let z = -0.14; z <= -0.08; z += 0.018) {
      for (const side of [-0.0272, 0.0272])
        box(0.002, 0.026, 0.008, side, 0.02, z, rubber);
    }
    pin(-0.022, -0.13, 0.056);
    pin(-0.022, 0.11, 0.056);
    // Perforated barrel shroud
    tube(0.024, -0.17, -0.29, 0.012, blued);
    for (const z of [-0.195, -0.225, -0.255])
      tube(0.0255, z, z - 0.01, 0.012, gunmetal);
    tube(0.011, -0.29, -0.345, 0.012, steel);
    tube(0.015, -0.33, -0.36, 0.012, blued);

    // Straight stick magazine
    profile(
      [
        [-0.105, -0.03],
        [-0.06, -0.03],
        [-0.048, -0.255],
        [-0.093, -0.258],
      ],
      0.03,
      gunmetal,
      mag,
    );
    box(0.036, 0.014, 0.056, 0, -0.262, -0.07, polymer, mag);
    profile(
      [
        [-0.165, -0.025],
        [-0.125, -0.025],
        [-0.13, -0.115],
        [-0.16, -0.115],
      ],
      0.036,
      polymer,
    );

    guard(-0.005, 0.075, -0.042);
    profile(
      [
        [0.065, -0.038],
        [0.125, -0.038],
        [0.155, -0.155],
        [0.1, -0.165],
        [0.085, -0.095],
      ],
      0.04,
      polymer,
    );
    // Wire stock
    for (const side of [-0.024, 0.024]) {
      tube(0.006, 0.14, 0.31, 0.03, steel, group, side);
      tube(0.006, 0.14, 0.31, -0.03, steel, group, side);
    }
    profile(
      [
        [0.3, 0.045],
        [0.325, 0.045],
        [0.325, -0.07],
        [0.3, -0.07],
      ],
      0.062,
      rubber,
    );

    // Tube red dot, ring centred at y = 0.118
    box(0.04, 0.014, 0.06, 0, 0.072, 0.012, blued);
    box(0.016, 0.02, 0.03, 0, 0.082, 0.012, blued);
    for (const z of [-0.022, 0.042]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.031, 0.006, 10, 28),
        blued,
      );
      ring.position.set(0, 0.118, z);
      group.add(ring);
    }
    const shell = new THREE.CylinderGeometry(0.032, 0.032, 0.064, 28, 1, true);
    const housing = new THREE.Mesh(shell, std(0x1a1d23, 0.35, 0.9));
    (housing.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    housing.rotation.x = Math.PI / 2;
    housing.position.set(0, 0.118, 0.01);
    group.add(housing);
    for (const side of [-0.038, 0.038])
      box(0.012, 0.018, 0.018, side, 0.118, 0.01, gunmetal);

    triggerHand(-0.093, 0.108);
    supportHand(-0.085, -0.147, 0.02);
    return model({
      group,
      action,
      muzzle: -0.38,
      support,
      mag,
      reach: new THREE.Vector3(0, -0.12, 0.07),
      flash: 0.75,
      tongue: 0.7,
      readout: new THREE.Vector3(-0.054, 0.032, 0.09),
      sight: 0.118,
      hip: new THREE.Vector3(0.16, -0.19, -0.48),
      actionTravel: 0.04,
      actionTime: 0.055,
      kick: 0.7,
      reticle: reticle(0.118, 0.01),
    });
  };

  const shotgun = () => {
    const group = new THREE.Group();
    const action = new THREE.Group();
    const support = new THREE.Group();
    const mag = new THREE.Group();
    const {
      box,
      profile,
      tube,
      pin,
      guard,
      triggerHand,
      supportHand,
      reticle,
    } = kit(group, support);

    profile(
      [
        [-0.11, -0.042],
        [-0.11, 0.036],
        [-0.09, 0.046],
        [0.11, 0.046],
        [0.15, 0.022],
        [0.15, -0.042],
      ],
      0.056,
      blued,
    );
    box(0.004, 0.026, 0.085, 0.029, 0.012, -0.01, rubber);
    box(0.005, 0.02, 0.07, 0.0295, 0.012, 0.002, steel);
    box(0.03, 0.004, 0.08, 0, -0.043, -0.03, rubber);
    pin(-0.012, 0.085, 0.06);
    pin(-0.012, -0.075, 0.06);

    // Barrel with vent rib, magazine tube and clamp
    tube(0.019, -0.11, -0.6, 0.024, gunmetal);
    box(0.012, 0.004, 0.47, 0, 0.047, -0.345, blued);
    for (let z = -0.55; z <= -0.14; z += 0.07)
      box(0.006, 0.006, 0.012, 0, 0.043, z, blued);
    tube(0.017, -0.11, -0.53, -0.022, blued);
    tube(0.02, -0.52, -0.55, -0.022, steel);
    profile(
      [
        [-0.5, -0.04],
        [-0.47, -0.04],
        [-0.47, 0.043],
        [-0.5, 0.043],
      ],
      0.046,
      blued,
    );
    tube(0.0055, -0.575, -0.59, 0.051, brass);

    // Wooden pump with grip grooves
    tube(0.034, -0.39, -0.23, -0.022, wood, action);
    for (let z = -0.37; z <= -0.25; z += 0.02)
      tube(0.0355, z, z + 0.006, -0.022, rubber, action);
    tube(0.035, -0.4, -0.39, -0.022, blued, action);
    for (const side of [-0.022, 0.022])
      box(0.004, 0.008, 0.14, side, -0.018, -0.17, steel, action);

    guard(0.02, 0.1, -0.04);
    // Wooden stock with a pistol-grip wrist
    profile(
      [
        [0.145, 0.022],
        [0.22, -0.004],
        [0.4, -0.01],
        [0.405, -0.13],
        [0.37, -0.135],
        [0.23, -0.085],
        [0.175, -0.14],
        [0.13, -0.132],
        [0.125, -0.042],
        [0.145, -0.038],
      ],
      0.046,
      wood,
    );
    box(0.05, 0.128, 0.022, 0, -0.07, 0.412, rubber);
    // Spare shells in a side saddle
    box(0.01, 0.045, 0.11, -0.032, 0.002, 0.02, polymer);
    for (let z = -0.02; z <= 0.06; z += 0.026) {
      const shell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.055, 14),
        hull,
      );
      shell.position.set(-0.045, 0.006, z);
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.012, 14),
        brass,
      );
      head.position.set(-0.045, -0.027, z);
      group.add(shell, head);
    }

    // The shell going in, shown only while loading
    tube(0.011, -0.055, 0.0, -0.058, hull, mag);
    tube(0.012, 0.0, 0.014, -0.058, brass, mag);

    triggerHand(-0.075, 0.135);
    supportHand(-0.058, -0.31, 0.034);
    return model({
      group,
      action,
      muzzle: -0.62,
      support,
      mag,
      reach: new THREE.Vector3(0, -0.005, 0.27),
      shells: true,
      flash: 1.7,
      tongue: 1.3,
      bore: 0.024,
      readout: new THREE.Vector3(-0.058, 0.01, 0.09),
      sight: 0.056,
      adsZ: -0.4,
      actionTravel: 0.1,
      actionDelay: 0.25,
      actionTime: 0.34,
      kick: 2.6,
      reticle: reticle(0.056, -0.2),
    });
  };

  const sniper = () => {
    const group = new THREE.Group();
    const action = new THREE.Group();
    const support = new THREE.Group();
    const mag = new THREE.Group();
    const {
      box,
      profile,
      tube,
      pin,
      rail,
      guard,
      triggerHand,
      supportHand,
      limb,
    } = kit(group, support);

    // One-piece chassis stock with a cheek rest
    profile(
      [
        [-0.4, -0.04],
        [-0.4, -0.004],
        [-0.36, 0.008],
        [0.12, 0.008],
        [0.19, -0.012],
        [0.24, 0.028],
        [0.38, 0.028],
        [0.41, 0.012],
        [0.415, -0.115],
        [0.37, -0.12],
        [0.25, -0.075],
        [0.19, -0.14],
        [0.14, -0.135],
        [0.13, -0.052],
        [-0.1, -0.052],
        [-0.2, -0.04],
      ],
      0.052,
      olive,
    );
    profile(
      [
        [0.22, 0.03],
        [0.36, 0.03],
        [0.35, 0.056],
        [0.235, 0.056],
      ],
      0.042,
      polymer,
    );
    box(0.056, 0.14, 0.022, 0, -0.048, 0.423, rubber);
    profile(
      [
        [-0.1, 0.005],
        [-0.1, 0.038],
        [0.12, 0.038],
        [0.12, 0.005],
      ],
      0.042,
      gunmetal,
    );
    // Long fluted barrel and muzzle brake
    tube(0.02, -0.1, -0.3, 0.022, blued, group, 0, 0.016);
    tube(0.016, -0.3, -0.82, 0.022, blued, group, 0, 0.012);
    for (const [x, y] of [
      [0.0135, 0.022],
      [-0.0135, 0.022],
      [0, 0.0355],
    ])
      box(0.004, 0.004, 0.34, x, y, -0.52, rubber);
    tube(0.021, -0.81, -0.89, 0.022, gunmetal);
    for (const z of [-0.825, -0.848, -0.871])
      box(0.046, 0.012, 0.009, 0, 0.022, z, rubber);
    // Folded bipod
    for (const side of [-0.02, 0.02]) {
      tube(0.006, -0.37, -0.56, -0.036, steel, group, side);
      tube(0.009, -0.55, -0.58, -0.036, rubber, group, side);
    }
    box(0.052, 0.018, 0.03, 0, -0.03, -0.375, blued);

    profile(
      [
        [-0.085, -0.05],
        [-0.015, -0.05],
        [-0.018, -0.12],
        [-0.082, -0.125],
      ],
      0.036,
      gunmetal,
      mag,
    );
    guard(0.015, 0.1, -0.05);
    pin(-0.025, -0.11, 0.056);
    pin(-0.025, 0.095, 0.056);

    // Scope with bells, turrets and rings
    rail(0.042, -0.08, 0.11);
    tube(0.022, -0.1, 0.12, 0.11, blued);
    tube(0.024, -0.1, -0.17, 0.11, blued, group, 0, 0.04);
    tube(0.04, -0.17, -0.215, 0.11, blued);
    tube(0.035, -0.216, -0.219, 0.11, lens);
    tube(0.023, 0.12, 0.15, 0.11, blued, group, 0, 0.032);
    tube(0.033, 0.15, 0.19, 0.11, polymer);
    tube(0.027, 0.191, 0.193, 0.11, lens);
    for (const z of [-0.055, 0.075]) {
      box(0.022, 0.05, 0.02, 0, 0.07, z, gunmetal);
      tube(0.027, z - 0.01, z + 0.01, 0.11, gunmetal);
    }
    limb([0, 0.13, 0.01], [0, 0.156, 0.01], 0.014, gunmetal, 0.014);
    pin(0.11, 0.01, 0.078, 0.014, gunmetal);

    // Bolt handle
    tube(0.012, 0.11, 0.16, 0.022, steel, action);
    box(0.06, 0.012, 0.014, 0.05, 0.018, 0.085, steel, action).rotation.z =
      -0.15;
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.019, 16, 12),
      polymer,
    );
    knob.position.set(0.088, 0.01, 0.085);
    action.add(knob);

    triggerHand(-0.085, 0.145);
    supportHand(-0.046, -0.24, 0.027);
    return model({
      group,
      action,
      muzzle: -0.9,
      support,
      mag,
      reach: new THREE.Vector3(0, -0.06, 0.19),
      flash: 1.8,
      tongue: 1.7,
      bore: 0.022,
      readout: new THREE.Vector3(-0.056, 0.02, 0.1),
      sight: 0.11,
      hip: new THREE.Vector3(0.17, -0.21, -0.5),
      actionTravel: 0.11,
      actionDelay: 0.35,
      actionTime: 0.6,
      kick: 3,
    });
  };

  const pistol = () => {
    const group = new THREE.Group();
    const action = new THREE.Group();
    const support = new THREE.Group();
    const mag = new THREE.Group();
    const {
      box,
      profile,
      tube,
      pin,
      guard,
      forearm,
      limb,
      finger,
      reticle,
      onSupport,
    } = kit(group, support);

    // Polymer frame with accessory rail and stippled grip
    profile(
      [
        [-0.12, -0.012],
        [-0.12, 0.016],
        [0.105, 0.016],
        [0.115, -0.004],
        [0.09, -0.018],
        [-0.055, -0.026],
        [-0.11, -0.026],
      ],
      0.038,
      polymer,
    );
    for (const z of [-0.105, -0.09, -0.075])
      box(0.04, 0.006, 0.006, 0, -0.022, z, rubber);
    profile(
      [
        [0.025, -0.008],
        [0.085, -0.008],
        [0.122, -0.145],
        [0.112, -0.158],
        [0.062, -0.156],
        [0.048, -0.075],
      ],
      0.038,
      polymer,
    );
    for (let y = -0.05; y >= -0.13; y -= 0.016) {
      box(
        0.041,
        0.006,
        0.034,
        0,
        y,
        0.07 + (-y - 0.05) * 0.28,
        rubber,
      ).rotation.x = -0.26;
    }
    box(0.044, 0.012, 0.062, 0, -0.163, 0.09, blued, mag).rotation.x = -0.06;
    box(0.03, 0.14, 0.038, 0, -0.092, 0.07, gunmetal, mag).rotation.x = -0.26;
    guard(-0.035, 0.04, -0.014);
    pin(0.002, 0.02, 0.044);
    box(0.004, 0.007, 0.028, -0.021, 0.006, 0.03, steel);

    // Slide with serrations, ejection port, barrel and iron sights
    profile(
      [
        [-0.125, 0.018],
        [-0.125, 0.05],
        [-0.112, 0.062],
        [0.108, 0.062],
        [0.112, 0.05],
        [0.112, 0.018],
      ],
      0.044,
      gunmetal,
      action,
    );
    for (let z = 0.055; z <= 0.1; z += 0.011) {
      for (const side of [-0.0223, 0.0223])
        box(0.002, 0.032, 0.005, side, 0.04, z, rubber, action);
    }
    box(0.003, 0.016, 0.046, 0.0222, 0.05, -0.012, rubber, action);
    box(0.02, 0.003, 0.046, 0.01, 0.0625, -0.012, steel, action);
    tube(0.009, -0.125, -0.134, 0.042, steel, action);
    tube(0.0055, -0.134, -0.1345, 0.042, rubber, action);
    box(0.006, 0.014, 0.01, 0, 0.069, -0.115, blued, action);
    box(0.004, 0.004, 0.002, 0, 0.072, -0.1095, tritium, action);
    for (const side of [-0.012, 0.012]) {
      box(0.011, 0.014, 0.012, side, 0.069, 0.096, blued, action);
      box(0.0035, 0.0035, 0.002, side, 0.071, 0.1025, tritium, action);
    }

    // Two-handed grip: firing hand on the right, support hand wrapping it
    limb([0.028, -0.045, 0.08], [0.028, -0.1, 0.098], 0.02, glove);
    for (let i = 0; i < 3; i++) {
      const y = -0.066 - i * 0.022;
      const z = 0.035 + i * 0.008;
      finger(
        [
          [0.03, y, z + 0.03],
          [0.022, y, z],
          [-0.016, y, z - 0.004],
          [-0.032, y, z + 0.022],
        ],
        0.0105,
      );
    }
    finger(
      [
        [0.03, -0.028, 0.06],
        [0.026, -0.022, 0.025],
        [0.007, -0.028, 0.004],
      ],
      0.0105,
    );
    forearm([0.032, -0.11, 0.12], [0.17, -0.3, 0.45]);
    onSupport(() => {
      limb([-0.026, -0.08, 0.075], [-0.024, -0.12, 0.088], 0.021, glove);
      for (let i = 0; i < 3; i++) {
        const y = -0.078 - i * 0.022;
        const z = 0.035 + i * 0.008;
        finger(
          [
            [-0.033, y, z + 0.028],
            [-0.02, y, z - 0.016],
            [0.018, y, z - 0.014],
            [0.033, y, z + 0.01],
          ],
          0.0095,
        );
      }
      finger(
        [
          [-0.022, -0.03, 0.085],
          [-0.028, -0.008, 0.045],
          [-0.028, -0.006, 0.005],
        ],
        0.012,
      );
      finger(
        [
          [-0.032, -0.055, 0.06],
          [-0.033, -0.035, 0.03],
          [-0.03, -0.03, -0.012],
        ],
        0.011,
      );
      forearm([-0.038, -0.12, 0.11], [-0.22, -0.31, 0.42]);
    });
    return model({
      group,
      action,
      muzzle: -0.17,
      support,
      mag,
      reach: new THREE.Vector3(0.02, -0.09, 0.05),
      locksBack: true,
      flash: 0.8,
      tongue: 0.6,
      bore: 0.042,
      readout: new THREE.Vector3(-0.05, 0.022, 0.08),
      sight: 0.072,
      hip: new THREE.Vector3(0.13, -0.16, -0.45),
      adsZ: -0.4,
      actionTravel: 0.055,
      actionTime: 0.1,
      kick: 1.5,
      reticle: reticle(0.072, -0.115),
    });
  };

  const minigun = () => {
    const group = new THREE.Group();
    const action = new THREE.Group();
    const support = new THREE.Group();
    const mag = new THREE.Group();
    const rotor = new THREE.Group();
    const {
      box,
      profile,
      tube,
      pin,
      guard,
      triggerHand,
      supportHand,
      reticle,
    } = kit(group, support);

    // Six barrels round a spindle, held together by clamp discs
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      const x = Math.cos(angle) * 0.034;
      const y = Math.sin(angle) * 0.034;
      tube(0.0105, -0.13, -0.66, y, blued, rotor, x);
      tube(0.013, -0.64, -0.68, y, gunmetal, rotor, x);
      tube(0.006, -0.68, -0.682, y, rubber, rotor, x);
    }
    tube(0.012, -0.13, -0.66, 0, steel, rotor);
    for (const z of [-0.19, -0.4, -0.6])
      tube(0.05, z, z - 0.018, 0, gunmetal, rotor);

    // Drive housing and receiver
    tube(0.062, 0.02, -0.14, 0, gunmetal);
    tube(0.067, -0.11, -0.135, 0, blued);
    profile(
      [
        [0.015, -0.062],
        [0.015, 0.062],
        [0.17, 0.062],
        [0.19, 0.035],
        [0.19, -0.05],
        [0.16, -0.062],
      ],
      0.105,
      blued,
    );
    for (const z of [0.05, 0.08, 0.11]) box(0.11, 0.05, 0.008, 0, 0, z, rubber);
    pin(0.035, 0.155, 0.116, 0.009);
    pin(-0.035, 0.155, 0.116, 0.009);
    // Electric motor on top
    tube(0.03, -0.01, 0.12, 0.08, polymer);
    tube(0.033, 0.015, 0.035, 0.08, steel);
    box(0.008, 0.008, 0.002, 0, 0.08, 0.121, red);

    // Carry handle over the barrels
    for (const z of [-0.12, 0.02])
      box(0.016, 0.07, 0.016, 0, 0.11, z, gunmetal);
    tube(0.012, -0.135, 0.035, 0.148, rubber);

    // Ammunition drum and the belt feeding up into the receiver
    box(0.11, 0.13, 0.13, -0.11, -0.085, 0.085, olive, mag);
    box(0.114, 0.018, 0.134, -0.11, -0.015, 0.085, blued, mag);
    for (let i = 0; i < 6; i++) {
      const x = -0.098 + i * 0.011;
      const y = 0.004 + Math.sin((i / 5) * Math.PI) * 0.022;
      tube(0.006, 0.05, 0.1, y, brass, mag, x);
    }
    box(0.012, 0.014, 0.02, 0.058, 0.01, 0.06, steel, action);

    guard(0.05, 0.13, -0.06);
    profile(
      [
        [0.12, -0.056],
        [0.18, -0.056],
        [0.21, -0.17],
        [0.155, -0.18],
        [0.14, -0.11],
      ],
      0.042,
      polymer,
    );

    triggerHand(-0.11, 0.165);
    supportHand(-0.064, -0.075, 0.05);
    return model({
      group,
      action,
      rotor,
      muzzle: -0.71,
      support,
      mag,
      reach: new THREE.Vector3(-0.06, -0.08, 0.16),
      flash: 1.15,
      tongue: 1.2,
      bore: 0,
      readout: new THREE.Vector3(-0.095, 0.06, 0.17),
      sight: 0.19,
      hip: new THREE.Vector3(0.19, -0.22, -0.56),
      adsZ: -0.5,
      actionTravel: 0.02,
      actionTime: 0.04,
      kick: 0.55,
      reticle: reticle(0.19, -0.12),
    });
  };

  return {
    rifle: rifle(),
    smg: smg(),
    shotgun: shotgun(),
    sniper: sniper(),
    pistol: pistol(),
    minigun: minigun(),
  };
}
