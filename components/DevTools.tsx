import {
  faFlagCheckered,
  faForwardStep,
  faHeartPulse,
  faInfinity,
  faShieldHalved,
  faXmark,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef } from "react";
import { JUGGERNAUT_SECTOR, SUIT_SECTOR } from "@/game/enemies";
import { themeFor } from "@/game/themes";
import type { Cheats } from "@/game/session/state";

const SECTORS = Array.from({ length: SUIT_SECTOR }, (_, i) => i + 1);

const TOGGLES: [keyof Cheats, string, string, IconDefinition][] = [
  ["godMode", "God mode", "Take no damage", faShieldHalved],
  ["infiniteAmmo", "Infinite ammo", "Magazines never empty", faInfinity],
];

const sectorName = (sector: number) =>
  sector === JUGGERNAUT_SECTOR
    ? "Boss fight"
    : sector === SUIT_SECTOR
      ? "Wear the suit"
      : themeFor(sector).name;

function Action({
  icon,
  label,
  hint,
  disabled,
  onClick,
}: {
  icon: IconDefinition;
  label: string;
  hint: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button className="dev-action" disabled={disabled} onClick={onClick}>
      <FontAwesomeIcon icon={icon} />
      <span>{label}</span>
      <small>{hint}</small>
    </button>
  );
}

/** The hidden testing panel. A native modal dialog, so Esc closes it. */
export default function DevTools({
  inRound,
  sector,
  cheats,
  onCheats,
  onJump,
  onClear,
  onFinale,
  onRefill,
  onClose,
}: {
  inRound: boolean;
  sector: number;
  cheats: Cheats;
  onCheats: (cheats: Cheats) => void;
  onJump: (sector: number) => void;
  onClear: () => void;
  onFinale: () => void;
  onRefill: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    // Otherwise the first button opens with a focus ring on it.
    dialog.current?.focus();
  }, []);

  /** Closes the panel, so that the game can take the mouse back. */
  const leave = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <dialog
      ref={dialog}
      className="dev-tools"
      tabIndex={-1}
      aria-label="Dev tools"
      onClose={onClose}
      onClick={(event) => {
        // Only the backdrop reports the dialog itself as the target.
        if (event.target === dialog.current) onClose();
      }}
      // Keeps F and the restart key from reaching the paused game.
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.code === "KeyL" && (event.ctrlKey || event.metaKey) && event.shiftKey) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="dev-body">
        <header>
          <div>
            <h3>DEV TOOLS</h3>
            <p>Scores are not saved for rounds that use these.</p>
          </div>
          <button className="dev-close" aria-label="Close" onClick={onClose}>
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </header>

        <section>
          <h4>
            Go to sector <span>starts a new round</span>
          </h4>
          <div className="dev-sectors">
            {SECTORS.map((n) => (
              <button
                key={n}
                className={n === sector ? "selected" : ""}
                aria-current={n === sector || undefined}
                // Each tile takes the colour of its sector's horizon.
                style={{ "--sky": themeFor(n).sky[3] } as React.CSSProperties}
                onClick={leave(() => onJump(n))}
              >
                <strong>{n}</strong>
                <small>{sectorName(n)}</small>
              </button>
            ))}
          </div>
        </section>

        <section>
          <h4>
            Actions {!inRound && <span>some need a round in progress</span>}
          </h4>
          <div className="dev-actions">
            <Action
              icon={faForwardStep}
              label="Clear sector"
              hint="Move on to the next"
              disabled={!inRound}
              onClick={leave(onClear)}
            />
            <Action
              icon={faHeartPulse}
              label="Refill"
              hint="Health, armour, ammo"
              disabled={!inRound}
              onClick={onRefill}
            />
            <Action
              icon={faFlagCheckered}
              label="Play finale"
              hint="The show at the end"
              onClick={leave(onFinale)}
            />
          </div>
        </section>

        <section>
          <h4>Cheats</h4>
          {TOGGLES.map(([key, label, hint, icon]) => (
            <button
              key={key}
              className="dev-toggle"
              role="switch"
              aria-checked={cheats[key]}
              onClick={() => onCheats({ ...cheats, [key]: !cheats[key] })}
            >
              <FontAwesomeIcon icon={icon} fixedWidth />
              <span>
                {label}
                <small>{hint}</small>
              </span>
              <i />
            </button>
          ))}
        </section>

        <footer>
          <kbd>Esc</kbd> to close
        </footer>
      </div>
    </dialog>
  );
}
