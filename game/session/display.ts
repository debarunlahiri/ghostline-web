import * as THREE from "three";
import { WEAPONS } from "../arsenal";
import {
  BRIGHTNESS_RANGE,
  DEFAULT_SETTINGS,
  EFFECTS,
  FOV_RANGE,
} from "../config";
import { IDLE_INPUT, type Motion } from "../animator";
import { boostLamps, Glow } from "../glow";
import {
  MAX_PIXELS,
  MIN_SCALE,
  MAX_SCALE,
  LEGS_PITCH,
  LEGS_SETTLE,
} from "./constants";
import { GameState } from "./state";

/** Graphics options, resolution, the camera and your own legs. */
export abstract class GameDisplay extends GameState {
  /** Puts the graphics options, other than resolution, into effect. */
  protected applyGraphics() {
    const { settings } = this;
    const within = (
      value: number,
      { min, max }: { min: number; max: number },
      fallback: number,
    ) =>
      Number.isFinite(value)
        ? THREE.MathUtils.clamp(value, min, max)
        : fallback;
    settings.fov = within(settings.fov, FOV_RANGE, DEFAULT_SETTINGS.fov);
    settings.brightness = within(
      settings.brightness,
      BRIGHTNESS_RANGE,
      DEFAULT_SETTINGS.brightness,
    );
    if (!(settings.effects in EFFECTS)) settings.effects = "full";
    this.renderer.toneMappingExposure = settings.brightness;
    this.effects.reduced = settings.effects === "reduced";
    this.level.sun.castShadow = settings.shadows;
    boostLamps(this.level.group, settings.glow);
    if (settings.glow) {
      this.glow ??= new Glow(
        this.renderer,
        this.scene,
        this.camera,
        this.weapon.scene,
        this.weapon.camera,
        (navigator.hardwareConcurrency || 8) > 4 ? 4 : 0,
      );
    } else {
      this.glow?.dispose();
      this.glow = null;
    }
  }

  /** Widens a vertical field of view on narrow screens, so the sides are not lost. */
  protected fitFov(fov: number) {
    const narrow = Math.max(1, 1.6 / this.camera.aspect);
    // The ceiling moves with the chosen field of view. A fixed one would leave
    // the slider with no effect on a window narrow enough to reach it.
    return Math.min(
      100 + this.settings.fov - DEFAULT_SETTINGS.fov,
      (Math.atan(Math.tan((fov * Math.PI) / 360) * narrow) * 360) / Math.PI,
    );
  }

  protected resize() {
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
    this.glow?.resize(width, height, this.renderer.getPixelRatio());
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.weapon.resize(width / height);
  }

  protected measureFps(elapsed: number) {
    // As above, a long gap says nothing about the frame rate.
    if (elapsed > 0.25) return;
    this.fpsTime += elapsed;
    this.fpsFrames += 1;
    if (this.fpsTime < 0.5) return;
    this.hud.fps = Math.round(this.fpsFrames / this.fpsTime);
    this.fpsTime = 0;
    this.fpsFrames = 0;
  }

  /** Lowers the resolution while frames are slow, and restores it slowly. */
  protected adaptResolution(elapsed: number) {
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

  /** Poses the player's own legs to match what they are doing. */
  protected updateLegs(dt: number) {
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
    this.legs.root.visible =
      this.legsWait === 0 && !player.prone && player.pitch < LEGS_PITCH;
  }

  protected render() {
    const spec = WEAPONS[this.equipped];
    const { mission } = this;
    // Magnification magnifies every wobble, so the view is held steadier. The
    // sniper's own sway replaces it altogether.
    const motion = !this.hud.ads ? 1 : mission ? 0 : spec.scope ? 0.08 : 0.4;
    this.camera.position.copy(this.player.cameraPosition(motion));
    this.camera.rotation.set(
      this.player.pitch + (mission ? mission.aimPitch : this.recoilPitch),
      this.player.yaw + (mission ? mission.aimYaw : this.recoilYaw),
      (this.player.roll + this.punch) * motion,
    );

    const rush = this.player.sliding ? 10 : this.player.sprinting ? 6 : 0;
    const hip = this.settings.fov + rush;
    const fov =
      mission?.scoped && this.hud.ads
        ? mission.fov(this.fitFov(this.settings.fov))
        : this.fitFov(this.hud.ads ? spec.adsFov : hip);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      // The sniper's eye is at the lens or it is not, so that view does not ease.
      this.camera.fov = mission
        ? fov
        : THREE.MathUtils.lerp(this.camera.fov, fov, 0.25);
      this.camera.updateProjectionMatrix();
    }

    this.legs.root.visible &&= this.hud.phase !== "menu";
    // Looking through a scope replaces the gun with the HUD overlay.
    const showGun = this.hud.phase !== "menu" && !(this.hud.ads && spec.scope);
    if (this.glow) return this.glow.render(showGun);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (!showGun) return;
    this.renderer.clearDepth();
    this.renderer.render(this.weapon.scene, this.weapon.camera);
  }
}
