/**
 * Holding Ctrl to walk suits a Mac. On Windows and Linux, Ctrl with W closes
 * the tab and a page cannot stop it, so walking starts on another key there.
 */
const APPLE =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * Rebindable controls. An input is a KeyboardEvent.code, or "Mouse0" to
 * "Mouse4" for a mouse button. Esc (pause) and the wheel (switch weapon) are
 * fixed.
 */
export const DEFAULT_BINDINGS = {
  forward: "KeyW",
  back: "KeyS",
  left: "KeyA",
  right: "KeyD",
  sprint: "ShiftLeft",
  walk: APPLE ? "ControlLeft" : "KeyB",
  crouch: "KeyC",
  prone: "KeyZ",
  jump: "Space",
  leanLeft: "KeyQ",
  leanRight: "KeyE",
  fire: "Mouse0",
  aim: "Mouse2",
  reload: "KeyR",
  plate: "KeyF",
  melee: "KeyV",
  grenade: "KeyG",
  launcher: "KeyT",
  weapon1: "Digit1",
  weapon2: "Digit2",
  weapon3: "Digit3",
  weapon4: "Digit4",
  weapon5: "Digit5",
  weapon6: "Digit6",
  lastWeapon: "KeyX",
  restart: "KeyY",
  zoomIn: "Equal",
  zoomOut: "Minus",
  zeroUp: "ArrowUp",
  zeroDown: "ArrowDown",
  focusFar: "ArrowRight",
  focusNear: "ArrowLeft",
};

export type Action = keyof typeof DEFAULT_BINDINGS;
/** The input for each action; "" when it has none. */
export type Bindings = Record<Action, string>;

const ACTIONS = Object.keys(DEFAULT_BINDINGS) as Action[];

/** Keys the system or the game keeps for itself. */
const RESERVED = new Set(["Escape", "MetaLeft", "MetaRight", "CapsLock", ""]);

export const canBind = (code: string) => !RESERVED.has(code);

/** Either Shift, Ctrl or Alt key counts as the same input. */
export const inputCode = (code: string) =>
  code.replace(/^(Shift|Control|Alt)Right$/, "$1Left");

export function actionFor(bindings: Bindings, code: string) {
  return ACTIONS.find((action) => bindings[action] === code);
}

/** Binds an input. An action that already had it takes the old one in swap. */
export function rebind(
  bindings: Bindings,
  action: Action,
  code: string,
): Bindings {
  const next = { ...bindings };
  const other = actionFor(bindings, code);
  if (other) next[other] = bindings[action];
  next[action] = code;
  return next;
}

/** Makes a usable set from whatever was saved. */
export function loadBindings(saved: unknown): Bindings {
  const stored = (saved ?? {}) as Partial<Record<Action, unknown>>;
  const next = { ...DEFAULT_BINDINGS };
  const used = new Set<string>();
  const has = (action: Action) => typeof stored[action] === "string";
  // Saved choices first, so a default added later cannot take one of them.
  for (const action of [...ACTIONS].sort((a, b) => +has(b) - +has(a))) {
    const value = stored[action];
    const code =
      typeof value === "string" ? inputCode(value) : DEFAULT_BINDINGS[action];
    next[action] = canBind(code) && !used.has(code) ? code : "";
    used.add(next[action]);
  }
  return next;
}

const NAMES: Record<string, string> = {
  "": "—",
  Equal: "=",
  Minus: "−",
  Mouse0: "Left click",
  Mouse1: "Middle click",
  Mouse2: "Right click",
  Mouse3: "Mouse 4",
  Mouse4: "Mouse 5",
  ShiftLeft: "Shift",
  ControlLeft: "Ctrl",
  AltLeft: "Alt",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

/** What to print on a key cap. */
export const keyName = (code: string) =>
  NAMES[code] ?? code.replace(/^(Key|Digit)/, "").replace(/^Numpad/, "Num ");
