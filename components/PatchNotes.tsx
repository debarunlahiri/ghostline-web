"use client";

import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef } from "react";
import { PATCH_NOTES } from "@/game/patch-notes";

/** A modal dialog, so Esc closes it and focus stays inside. */
export default function PatchNotes({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="notes"
      aria-label="Patch notes"
      onClose={onClose}
      onClick={(event) => {
        // Only the backdrop reports the dialog itself as the target.
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="notes-body">
        <header>
          <h3>Patch notes</h3>
          <button onClick={onClose} aria-label="Close">
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </header>
        <div className="notes-list">
        {PATCH_NOTES.map(({ version, date, sections }) => (
          <section key={version}>
            <h4>
              Version {version} <span>{date}</span>
            </h4>
            {sections.map(({ title, items }) => (
              <div key={title}>
                <h5>{title}</h5>
                <ul>
                  {items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
        </div>
      </div>
    </dialog>
  );
}
