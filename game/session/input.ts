import { LOADOUT, loadoutFor } from "../arsenal";
import { actionFor, inputCode, type Action } from "../controls";
import { TRIGGER_BUFFER, RADIANS_PER_PIXEL } from "./constants";
import { GameEnemies } from "./enemies";

/** How much further a finger turns the view than a mouse moved the same way. */
const TOUCH_LOOK = 2.2;

/** Pointer lock, keyboard, mouse and touch. */
export abstract class GameInput extends GameEnemies {
  abstract start(): void;
  abstract resume(): void;

  protected lock() {
    if (this.touch) return;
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

  /** Lets go of everything held. */
  protected releaseAll() {
    this.keys.clear();
    this.cancelThrow();
    this.firing = false;
    this.aiming = false;
  }

  private inRound() {
    return this.hud.phase === "warmup" || this.hud.phase === "live";
  }

  /** Stops the round. With a mouse, losing the pointer lock does this. */
  pause() {
    if (!this.inRound() || this.hud.paused) return;
    if (document.pointerLockElement === this.renderer.domElement)
      return document.exitPointerLock();
    this.releaseAll();
    this.hud.paused = true;
    this.emit();
  }

  /** Turns the view by a distance in pixels of mouse movement. */
  private turn(dx: number, dy: number) {
    const zoom = Math.min(
      1,
      Math.tan((this.camera.fov * Math.PI) / 360) /
        Math.tan((this.fitFov(this.settings.fov) * Math.PI) / 360),
    );
    const { sensitivity, aimSensitivity, invertY } = this.settings;
    this.player.look(
      dx,
      invertY ? -dy : dy,
      RADIANS_PER_PIXEL *
        sensitivity *
        (this.hud.ads ? aimSensitivity : 1) *
        zoom,
    );
    this.weapon.sway(dx, dy);
  }

  /** A finger dragging across the view. */
  touchLook(dx: number, dy: number) {
    if (this.inRound() && !this.hud.paused)
      this.turn(dx * TOUCH_LOOK, dy * TOUCH_LOOK);
  }

  /**
   * The thumb stick: x is right and y is forward, each -1 to 1. `sprint` is set
   * while it is pushed past its ring.
   */
  touchMove(x: number, y: number, sprint: boolean) {
    if (!this.inRound() || this.hud.paused) return;
    const hold = (action: Action, on: boolean) => {
      if (on) this.keys.add(action);
      else this.keys.delete(action);
    };
    hold("forward", y > 0.35);
    hold("back", y < -0.35);
    hold("right", x > 0.35);
    hold("left", x < -0.35);
    if (sprint && !this.keys.has("sprint")) {
      // Running off stands you up.
      this.keys.delete("crouch");
      this.act("sprint");
    } else if (!sprint) this.keys.delete("sprint");
  }

  /** An on-screen button going down. */
  touchDown(action: Action) {
    if (!this.inRound() || this.hud.paused) return;
    if (action === "aim") {
      // Aiming and crouching stay on until tapped again: no finger is spare.
      this.aiming = !this.aiming;
      return;
    }
    if (action === "crouch" && this.keys.has("crouch")) {
      this.keys.delete("crouch");
      // A second tap during a slide cancels it.
      if (this.player.sliding) this.player.pressCrouch();
      return;
    }
    if (action === "jump") this.keys.delete("crouch");
    this.act(action);
  }

  touchUp(action: Action) {
    if (action !== "aim" && action !== "crouch") this.stop(action);
  }

  /** Steps through the weapons carried: 1 is the next, -1 the one before. */
  cycleWeapon(step: number) {
    if (!this.inRound() || this.hud.paused || this.mission) return;
    const owned = loadoutFor(this.director.rules.sector);
    const index =
      (owned.indexOf(this.equipped) + step + owned.length) % owned.length;
    this.equip(owned[index]);
  }

  protected bindInput() {
    const { signal } = this.abort;
    const canvas = this.renderer.domElement;
    const locked = () => document.pointerLockElement === canvas;
    const inRound = () => this.inRound();

    // A call or a switch of app must not leave the round running.
    document.addEventListener(
      "visibilitychange",
      () => {
        if (this.touch && document.hidden) this.pause();
      },
      { signal },
    );

    document.addEventListener(
      "pointerlockchange",
      () => {
        this.releaseAll();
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
        const code = inputCode(event.code);
        const action = actionFor(this.settings.bindings, code);
        const gameKey =
          action !== undefined ||
          code === "KeyF" ||
          // Stops browser shortcuts and menus firing in the middle of a fight.
          (locked() && (event.ctrlKey || event.altKey));
        if (gameKey && !event.metaKey) event.preventDefault();
        if (event.repeat) return;
        if (code === "KeyF" && this.hud.paused) return this.resume();
        if (action === "restart") return this.start();
        if (locked()) this.press(code);
      },
      { signal },
    );
    window.addEventListener(
      "keyup",
      (event) => {
        // Letting go of Alt would open the browser menu on Windows and Linux.
        if (locked() && event.key === "Alt") event.preventDefault();
        this.release(inputCode(event.code));
      },
      { signal },
    );
    // Switching away can swallow the key going up, leaving it stuck down.
    window.addEventListener("blur", () => this.releaseAll(), { signal });

    window.addEventListener(
      "mousemove",
      (event) => {
        if (!locked()) return;
        // Ctrl-click on macOS can swallow the mouseup, so trust the button state.
        if ((event.buttons & 1) === 0) this.release("Mouse0");
        this.turn(event.movementX, event.movementY);
      },
      { signal },
    );
    window.addEventListener(
      "mousedown",
      (event) => {
        if (!locked()) return;
        // Stops the side buttons going back or forward a page.
        event.preventDefault();
        // While Ctrl is held, macOS can report a left click as a right click.
        const faked =
          event.button === 2 && event.ctrlKey && (event.buttons & 2) === 0;
        const code = `Mouse${faked ? 0 : event.button}`;
        if (actionFor(this.settings.bindings, code) === "restart")
          return this.start();
        this.press(code);
      },
      { signal },
    );
    window.addEventListener(
      "mouseup",
      (event) => {
        if (locked()) event.preventDefault();
        this.release(`Mouse${event.button}`);
        if ((event.buttons & 1) === 0) this.release("Mouse0");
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
          event.timeStamp - this.lastWheel < (this.mission ? 60 : 180)
        )
          return;
        this.lastWheel = event.timeStamp;
        // With one rifle, the wheel turns the scope's zoom ring.
        if (this.mission)
          return this.mission.changeZoom(event.deltaY > 0 ? -1 : 1);
        this.cycleWeapon(event.deltaY > 0 ? 1 : -1);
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

  /** A bound key or mouse button going down during a round. */
  protected press(code: string) {
    const action = actionFor(this.settings.bindings, code);
    if (action) this.act(action);
  }

  private act(action: Action) {
    this.keys.add(action);
    if (this.mission) return this.sniperAct(action);
    if (action === "jump") this.player.queueJump();
    if (action === "crouch") this.player.pressCrouch();
    // No going to ground in the suit.
    if (action === "prone" && (!this.juggernaut || this.player.prone))
      this.player.pressProne();
    if (action === "sprint") this.player.pressSprint();
    if (action === "reload") this.reload();
    if (action === "plate") this.insertPlate();
    if (action === "melee") this.melee();
    if (action === "grenade") this.readyThrow();
    if (action === "launcher") this.launch();
    if (action === "lastWeapon") this.equip(this.previous);
    if (action === "aim") this.aiming = true;
    if (action === "fire") {
      // Pulling the trigger abandons the plate.
      // With a throw lined up, the trigger calls it off instead.
      if (this.aimingThrow) return this.cancelThrow();
      this.plateTime = 0;
      this.firing = true;
      this.triggerBuffer = TRIGGER_BUFFER;
      if (this.magazines[this.equipped] === 0) this.sound.empty();
    }
    if (action.startsWith("weapon")) {
      const slot = LOADOUT[Number(action.slice("weapon".length)) - 1];
      if (slot) this.equip(slot);
    }
  }

  /** The few things a sniper's controls do. */
  private sniperAct(action: Action) {
    const mission = this.mission!;
    if (action === "jump") this.player.queueJump();
    if (action === "crouch") this.player.pressCrouch();
    if (action === "prone") this.player.pressProne();
    // Behind the scope the sprint key holds the breath, and must not stand you up.
    if (action === "sprint" && !this.aiming) this.player.pressSprint();
    if (action === "aim") this.aiming = true;
    if (action === "fire") {
      this.firing = true;
      mission.trigger();
    }
    if (action === "weapon1") mission.switchTo("sniper");
    if (action === "weapon2") mission.switchTo("ar");
    if (action === "lastWeapon") mission.switchTo();
    if (action === "reload") mission.reload();
    if (action === "zoomIn") mission.changeZoom(1);
    if (action === "zoomOut") mission.changeZoom(-1);
    if (action === "zeroUp") mission.changeZero(1);
    if (action === "zeroDown") mission.changeZero(-1);
    if (action === "focusFar") mission.changeFocus(1);
    if (action === "focusNear") mission.changeFocus(-1);
  }

  protected release(code: string) {
    const action = actionFor(this.settings.bindings, code);
    if (action) this.stop(action);
  }

  private stop(action: Action) {
    this.keys.delete(action);
    if (action === "fire") this.firing = false;
    if (action === "aim") this.aiming = false;
    if (action === "grenade" && this.aimingThrow) {
      this.cancelThrow();
      this.toss();
    }
  }
}
