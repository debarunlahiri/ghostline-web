import { LOADOUT, loadoutFor } from "../arsenal";
import { actionFor, inputCode } from "../controls";
import { TRIGGER_BUFFER, RADIANS_PER_PIXEL } from "./constants";
import { GameEnemies } from "./enemies";

/** Pointer lock, keyboard and mouse. */
export abstract class GameInput extends GameEnemies {
  abstract start(): void;
  abstract resume(): void;

  protected lock() {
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

  protected bindInput() {
    const { signal } = this.abort;
    const canvas = this.renderer.domElement;
    const locked = () => document.pointerLockElement === canvas;
    const inRound = () =>
      this.hud.phase === "warmup" || this.hud.phase === "live";

    document.addEventListener(
      "pointerlockchange",
      () => {
        this.keys.clear();
        this.cancelThrow();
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
    window.addEventListener(
      "blur",
      () => {
        this.keys.clear();
        this.cancelThrow();
        this.firing = false;
        this.aiming = false;
      },
      { signal },
    );

    window.addEventListener(
      "mousemove",
      (event) => {
        if (!locked()) return;
        // Ctrl-click on macOS can swallow the mouseup, so trust the button state.
        if ((event.buttons & 1) === 0) this.release("Mouse0");
        const zoom = Math.min(
          1,
          Math.tan((this.camera.fov * Math.PI) / 360) /
            Math.tan((this.fitFov(this.settings.fov) * Math.PI) / 360),
        );
        const { sensitivity, aimSensitivity, invertY } = this.settings;
        this.player.look(
          event.movementX,
          invertY ? -event.movementY : event.movementY,
          RADIANS_PER_PIXEL *
            sensitivity *
            (this.hud.ads ? aimSensitivity : 1) *
            zoom,
        );
        this.weapon.sway(event.movementX, event.movementY);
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

  /** A bound key or mouse button going down during a round. */
  protected press(code: string) {
    const action = actionFor(this.settings.bindings, code);
    if (!action) return;
    this.keys.add(action);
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

  protected release(code: string) {
    const action = actionFor(this.settings.bindings, code);
    if (!action) return;
    this.keys.delete(action);
    if (action === "fire") this.firing = false;
    if (action === "aim") this.aiming = false;
    if (action === "grenade" && this.aimingThrow) {
      this.cancelThrow();
      this.toss();
    }
  }
}
