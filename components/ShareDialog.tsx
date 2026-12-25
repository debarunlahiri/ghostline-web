"use client";

import {
  faFacebook,
  faLinkedin,
  faWhatsapp,
  faXTwitter,
} from "@fortawesome/free-brands-svg-icons";
import {
  faCopy,
  faDownload,
  faShareNodes,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useRef, useState } from "react";
import { formatNumber } from "@/game/format";
import { shareCard, type CardStats } from "@/game/share-card";

const FILE = "ghostline-result.png";
/** The game's public address, given in posts even when playing elsewhere. */
const WEBSITE = "http://ghostline.lambrk.com/";

const LOGOS = {
  X: faXTwitter,
  WhatsApp: faWhatsapp,
  LinkedIn: faLinkedin,
  Facebook: faFacebook,
};
type Site = keyof typeof LOGOS;

/** Shows the result card, with ways to get it onto social media. */
export default function ShareDialog({
  stats,
  onClose,
}: {
  stats: CardStats;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const download = useRef<HTMLAnchorElement>(null);
  const [card, setCard] = useState<{ file: File; url: string } | null>(null);
  const [note, setNote] = useState("");
  /** The site being posted to, and whether the card made it to the clipboard. */
  const [picked, setPicked] = useState<{
    name: string;
    url: string;
    copied: boolean;
  } | null>(null);
  // The card is drawn once, from the result as it was when this opened.
  const result = useRef(stats);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    let url = "";
    let gone = false;
    void shareCard(result.current).then((blob) => {
      if (gone) return;
      url = URL.createObjectURL(blob);
      setCard({ file: new File([blob], FILE, { type: blob.type }), url });
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  const text = `I cleared all sectors in Ghostline with ${formatNumber(stats.score)} points!`;
  // Where the game is online. A link to your own computer would open for
  // nobody else, so there is none unless the public address is given.
  const site =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (/^(localhost|127\.|\[::1\])/.test(location.hostname)
      ? ""
      : location.origin);
  const query = new URLSearchParams({
    s: String(stats.score),
    k: String(stats.kills),
    a: String(stats.accuracy),
    h: String(stats.headshots),
    t: String(stats.seconds),
  });
  // This page carries the card, so the sites show it under the link.
  const link = site ? `${site.replace(/\/$/, "")}/share?${query}` : "";
  const words = encodeURIComponent(text);
  const address = encodeURIComponent(link);
  const website = encodeURIComponent(WEBSITE);
  const sites: [Site, string][] = link
    ? [
        ["X", `https://twitter.com/intent/tweet?text=${words}&url=${address}`],
        ["WhatsApp", `https://wa.me/?text=${words}%20${address}`],
        ["LinkedIn", `https://www.linkedin.com/sharing/share-offsite/?url=${address}`],
        ["Facebook", `https://www.facebook.com/sharer/sharer.php?u=${address}`],
      ]
    : [
        ["X", `https://twitter.com/intent/tweet?text=${words}&url=${website}`],
        ["WhatsApp", `https://wa.me/?text=${words}%20${website}`],
        [
          "LinkedIn",
          `https://www.linkedin.com/feed/?shareActive=true&text=${words}%20${website}`,
        ],
      ];
  const sheet = card && navigator.canShare?.({ files: [card.file] });

  const copy = async () => {
    if (!card) return false;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": card.file }),
      ]);
      return true;
    } catch {
      return false;
    }
  };

  return (
    <dialog
      ref={dialog}
      className="notes"
      aria-label="Share your result"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="notes-body">
        <header>
          <h3>Share your result</h3>
          <button onClick={onClose} aria-label="Close">
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </header>
        <div className="notes-list share">
          {card ? (
            // A picture made in the browser, which next/image cannot improve.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.url} alt={text} />
          ) : (
            <p>Drawing your card…</p>
          )}
          <div className="share-buttons">
            {sheet && (
              <button
                className="primary"
                onClick={() =>
                  // Closing the sheet rejects, which needs no message.
                  void navigator
                    .share({ files: [card.file], text, url: link || WEBSITE })
                    .catch(() => {})
                }
              >
                <FontAwesomeIcon icon={faShareNodes} /> Share card
              </button>
            )}
            {sites.map(([name, url]) => (
              <button
                key={name}
                disabled={!card}
                onClick={async () => {
                  // With a link the site shows the card by itself.
                  if (link) {
                    window.open(url, "_blank", "noopener,noreferrer");
                    return;
                  }
                  // Copy while this page still has focus: opening the site
                  // first would stop the clipboard being written.
                  const copied = await copy();
                  setNote("");
                  setPicked({ name, url, copied });
                  if (!copied) download.current?.click();
                }}
              >
                <FontAwesomeIcon icon={LOGOS[name]} /> {name}
              </button>
            ))}
            <button
              onClick={async () =>
                setNote(
                  (await copy())
                    ? "Card copied."
                    : "Copying is not available. Download it instead.",
                )
              }
            >
              <FontAwesomeIcon icon={faCopy} /> Copy card
            </button>
            {card && (
              <a ref={download} href={card.url} download={FILE}>
                <FontAwesomeIcon icon={faDownload} /> Download
              </a>
            )}
          </div>
          {note && <p role="status">{note}</p>}
          {picked && (
            <div className="share-next" role="status">
              <p>
                {picked.copied ? (
                  <>
                    <strong>Card copied.</strong> A link cannot attach pictures,
                    so open {picked.name}, click in the post and press{" "}
                    <kbd>⌘V</kbd> or <kbd>Ctrl+V</kbd>.
                  </>
                ) : (
                  <>
                    <strong>Card downloaded.</strong> Open {picked.name} and add
                    {" "}
                    {FILE} to your post with its picture button.
                  </>
                )}
              </p>
              <a href={picked.url} target="_blank" rel="noopener noreferrer">
                Open {picked.name}
              </a>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
