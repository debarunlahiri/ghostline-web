"use client";

import {
  faBatteryFull,
  faBolt,
  faCrosshairs,
  faVolumeLow,
  faGaugeHigh,
  faRulerHorizontal,
  faShield,
  faSliders,
  faVolumeXmark,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef, useState } from "react";
import {
  AMMO,
  BARRELS,
  DEFAULT_SETUP,
  MAGAZINES,
  SCOPES,
  SLOTS,
  SUPPRESSORS,
  type SlotId,
  type SniperSetup,
} from "@/game/sniper/loadout";
import {
  kineticEnergy,
  muzzleVelocity,
  solve,
  stability,
  STANDARD,
  zeroAngle,
} from "@/game/sniper/physics";

export const SLOT_ICONS = {
  scope: faCrosshairs,
  suppressor: faVolumeXmark,
  ammo: faBolt,
  barrel: faRulerHorizontal,
  carbine: faVolumeLow,
  support: faSliders,
  stock: faShield,
  magazine: faBatteryFull,
  accessory: faGaugeHigh,
};

export const partsOf = (
  slot: SlotId,
): Record<string, { label: string; detail: string }> => SLOTS[slot].parts;

/** What the chosen parts add up to, so a choice can be judged. */
export function figures(setup: SniperSetup): [string, string][] {
  const ammo = AMMO[setup.ammo];
  const suppressor = SUPPRESSORS[setup.suppressor];
  const scope = SCOPES[setup.scope];
  const barrel = BARRELS[setup.barrel];
  const velocity =
    muzzleVelocity(ammo, barrel.metres, 15) * suppressor.velocity;
  const load = {
    cartridge: ammo,
    velocity,
    stability: stability(ammo, velocity, STANDARD),
  };
  const still = { x: 0, y: 0, z: 0 };
  const at300 = solve(
    load,
    STANDARD,
    300,
    still,
    0,
    zeroAngle(load, STANDARD, 100),
  );
  return [
    ["Zoom", `${scope.min}–${scope.max}×`],
    ["Muzzle speed", `${Math.round(velocity)} m/s`],
    ["Muzzle energy", `${Math.round(kineticEnergy(ammo.mass, velocity))} J`],
    ["Drop at 300 m", `${at300.drop.toFixed(2)} m`],
    ["Speed at 300 m", `${Math.round(at300.speed)} m/s`],
    [
      "Heard within",
      `${Math.round(suppressor.noise * ammo.noise * barrel.noise)} m`,
    ],
    ["Magazine", `${MAGAZINES[setup.magazine].size} rounds`],
  ];
}

export function Figures({ setup }: { setup: SniperSetup }) {
  return (
    <dl className="figures">
      {figures(setup).map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The attachment bench: a part of the rifle down the side, its choices beside. */
export default function RifleDialog({
  setup,
  first,
  onChange,
  onClose,
}: {
  setup: SniperSetup;
  /** The part to open at. */
  first: SlotId;
  onChange: (setup: SniperSetup) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [slot, setSlot] = useState<SlotId>(first);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="dialog rifle"
      aria-label="Build your rifle"
      onClose={onClose}
      onClick={(event) => {
        // Only the backdrop reports the dialog itself as the target.
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="dialog-body">
        <aside>
          <h2>Your rifle</h2>
          <nav>
            {(Object.keys(SLOTS) as SlotId[]).map((key) => (
              <button
                key={key}
                className={slot === key ? "selected" : ""}
                aria-pressed={slot === key}
                onClick={() => setSlot(key)}
              >
                <FontAwesomeIcon icon={SLOT_ICONS[key]} fixedWidth />
                <span>
                  {SLOTS[key].title}
                  <small>{partsOf(key)[setup[key]]?.label}</small>
                </span>
              </button>
            ))}
          </nav>
        </aside>
        <section>
          <header>
            <h3>{SLOTS[slot].title}</h3>
            <button onClick={onClose} aria-label="Close">
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </header>
          <div className="dialog-content">
            {Object.entries(partsOf(slot)).map(([id, part]) => (
              <button
                key={id}
                className={setup[slot] === id ? "option selected" : "option"}
                aria-pressed={setup[slot] === id}
                onClick={() => onChange({ ...setup, [slot]: id })}
              >
                <b>{part.label}</b>
                <span>{part.detail}</span>
              </button>
            ))}
            <Figures setup={setup} />
          </div>
          <footer>
            <button onClick={() => onChange(DEFAULT_SETUP)}>Reset rifle</button>
            <button className="primary" onClick={onClose}>
              Done
            </button>
          </footer>
        </section>
      </div>
    </dialog>
  );
}
