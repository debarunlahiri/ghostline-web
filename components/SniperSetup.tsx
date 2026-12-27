import { faScrewdriverWrench } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import {
  SLOTS,
  type SlotId,
  type SniperSetup as Setup,
} from "@/game/sniper/loadout";
import RifleDialog, { Figures, partsOf, SLOT_ICONS } from "./RifleDialog";

/** The rifle at a glance on the main menu; any part opens the bench at it. */
export default function SniperSetup({
  setup,
  onChange,
}: {
  setup: Setup;
  onChange: (setup: Setup) => void;
}) {
  const [open, setOpen] = useState<SlotId | null>(null);

  // The bench sits beside the card, not in it, so the card's styles stay out.
  return (
    <>
      <section className="loadout" aria-label="Your rifle">
        <header>
          <h3>Your rifles</h3>
          <button onClick={() => setOpen("scope")}>
            <FontAwesomeIcon icon={faScrewdriverWrench} /> Customize
          </button>
        </header>
        <div className="loadout-parts">
          {(Object.keys(SLOTS) as SlotId[]).map((slot) => (
            <button key={slot} onClick={() => setOpen(slot)}>
              <FontAwesomeIcon icon={SLOT_ICONS[slot]} fixedWidth />
              <span>
                <small>{SLOTS[slot].title}</small>
                {partsOf(slot)[setup[slot]]?.label}
              </span>
            </button>
          ))}
        </div>
        <Figures setup={setup} />
        <p className="sidearm">
          Also carried: a 5.56 assault rifle. Press 2 in the field.
        </p>
      </section>
      {open && (
        <RifleDialog
          setup={setup}
          first={open}
          onChange={onChange}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
