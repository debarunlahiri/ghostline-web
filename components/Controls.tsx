import {
  faAnglesDown,
  faAnglesUp,
  faArrowDown,
  faArrowLeft,
  faArrowRight,
  faArrowUp,
  faBed,
  faArrowsRotate,
  faBackwardStep,
  faBomb,
  faBullseye,
  faClockRotateLeft,
  faEye,
  faGun,
  faHandFist,
  faPause,
  faPersonRunning,
  faReply,
  faRightLeft,
  faShare,
  faShieldHalved,
  faShoePrints,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useState } from "react";
import { LOADOUT, WEAPONS } from "@/game/arsenal";
import {
  canBind,
  DEFAULT_BINDINGS,
  inputCode,
  keyName,
  rebind,
  type Action,
  type Bindings,
} from "@/game/controls";

/** A row holds a rebindable action, or a fixed input's name. */
type Control = [
  icon: IconDefinition,
  label: string,
  input: Action | { fixed: string },
];

const GROUPS: [title: string, controls: Control[]][] = [
  [
    "Movement",
    [
      [faArrowUp, "Forward", "forward"],
      [faArrowDown, "Back", "back"],
      [faArrowLeft, "Left", "left"],
      [faArrowRight, "Right", "right"],
      [faPersonRunning, "Sprint", "sprint"],
      [faShoePrints, "Walk quietly", "walk"],
      [faAnglesDown, "Crouch · slide · roll", "crouch"],
      [faBed, "Prone", "prone"],
      [faAnglesUp, "Jump · vault · climb", "jump"],
      [faReply, "Lean left", "leanLeft"],
      [faShare, "Lean right", "leanRight"],
    ],
  ],
  [
    "Combat",
    [
      [faBullseye, "Fire", "fire"],
      [faEye, "Aim", "aim"],
      [faArrowsRotate, "Reload", "reload"],
      [faShieldHalved, "Insert armour plate", "plate"],
      [faHandFist, "Melee", "melee"],
      [faBomb, "Grenade", "grenade"],
      [faBomb, "Grenade launcher (sector 10)", "launcher"],
    ],
  ],
  [
    "Warzone",
    [
      [faRightLeft, "Sniper / assault rifle", { fixed: "1 / 2" }],
      [faEye, "Hold breath (scoped)", "sprint"],
      [faBullseye, "Zoom in (or wheel)", "zoomIn"],
      [faBullseye, "Zoom out", "zoomOut"],
      [faArrowUp, "Zero range up", "zeroUp"],
      [faArrowDown, "Zero range down", "zeroDown"],
      [faArrowRight, "Focus farther", "focusFar"],
      [faArrowLeft, "Focus nearer", "focusNear"],
    ],
  ],
  [
    "Weapons & game",
    [
      ...LOADOUT.map((id, i): Control => [
        faGun,
        WEAPONS[id].short,
        `weapon${i + 1}` as Action,
      ]),
      [faRightLeft, "Cycle weapons", { fixed: "Wheel" }],
      [faClockRotateLeft, "Last weapon", "lastWeapon"],
      [faBackwardStep, "Restart", "restart"],
      [faPause, "Pause", { fixed: "Esc" }],
    ],
  ],
];

/** Takes the next key or mouse button, before anything else can act on it. */
function useCapture(active: boolean, onInput: (code: string | null) => void) {
  useEffect(() => {
    if (!active) return;
    const swallow = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const key = (event: KeyboardEvent) => {
      swallow(event);
      if (event.code === "Escape") return onInput(null);
      const code = inputCode(event.code);
      if (canBind(code)) onInput(code);
    };
    const mouse = (event: MouseEvent) => {
      swallow(event);
      // The click that follows must not press whatever is under the pointer.
      const types = ["click", "auxclick", "contextmenu", "mouseup"];
      for (const type of types) window.addEventListener(type, swallow, true);
      window.addEventListener(
        "mouseup",
        () =>
          window.setTimeout(() => {
            for (const type of types)
              window.removeEventListener(type, swallow, true);
          }),
        { capture: true, once: true },
      );
      onInput(`Mouse${event.button}`);
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("mousedown", mouse, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("mousedown", mouse, true);
    };
  }, [active, onInput]);
}

export default function Controls({
  bindings,
  onChange,
}: {
  bindings: Bindings;
  onChange: (bindings: Bindings) => void;
}) {
  const [waiting, setWaiting] = useState<Action | null>(null);

  useCapture(waiting !== null, (code) => {
    if (waiting && code) onChange(rebind(bindings, waiting, code));
    setWaiting(null);
  });

  return (
    <div className="controls">
      <p className="hint">
        {waiting
          ? "Press a key or mouse button. Esc cancels."
          : "Click a key to change it. Your controls are saved in this browser."}
      </p>
      {GROUPS.map(([title, controls]) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul>
            {controls.map(([icon, label, input]) => (
              <li key={`${title} ${label}`}>
                <FontAwesomeIcon icon={icon} fixedWidth />
                <span>{label}</span>
                <span className="keys">
                  {typeof input === "string" ? (
                    <button
                      className={waiting === input ? "bind selected" : "bind"}
                      aria-label={`Change ${label}`}
                      onClick={(event) => {
                        // Or Space and Enter would press it again.
                        event.currentTarget.blur();
                        setWaiting(input);
                      }}
                    >
                      {waiting === input ? "…" : keyName(bindings[input])}
                    </button>
                  ) : (
                    <kbd>{input.fixed}</kbd>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <button className="reset" onClick={() => onChange(DEFAULT_BINDINGS)}>
        Reset controls to default
      </button>
    </div>
  );
}
