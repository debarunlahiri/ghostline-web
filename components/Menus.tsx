import {
  faCrosshairs,
  faGear,
  faHouse,
  faMap,
  faPlay,
  faRotateRight,
  faShareNodes,
  faStopwatch,
  faTrophy,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useState } from "react";
import {
  DIFFICULTY,
  DURATIONS,
  MAPS,
  type Difficulty,
  type MapId,
  type HudState,
  type Mode,
  type Settings,
} from "@/game/config";
import { keyName } from "@/game/controls";
import { formatNumber } from "@/game/format";
import { VERSION } from "@/game/patch-notes";
import PatchNotes from "./PatchNotes";
import SettingsDialog from "./SettingsDialog";
import ShareDialog from "./ShareDialog";
import SniperSetup from "./SniperSetup";
import { useTouch } from "./useTouch";

const MODE_ICONS = {
  freeroam: faMap,
  timed: faStopwatch,
  sniper: faCrosshairs,
};

const MODES: Record<Mode, string> = {
  freeroam: "Free roam",
  timed: "Timed session",
  sniper: "Warzone",
};

const formatClock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

interface SettingsProps {
  settings: Settings;
  onChange: (settings: Settings) => void;
}

function MatchOptions({ settings, onChange }: SettingsProps) {
  return (
    <div className="settings match">
      <div className="row">
        <span>Mode</span>
        <div className="choices segmented">
          {(Object.keys(MODES) as Mode[]).map((mode) => (
            <button
              key={mode}
              className={settings.mode === mode ? "selected" : ""}
              onClick={() => onChange({ ...settings, mode })}
            >
              <FontAwesomeIcon icon={MODE_ICONS[mode]} /> {MODES[mode]}
            </button>
          ))}
        </div>
      </div>
      {settings.mode === "freeroam" && (
        <div className="row">
          <span>Map</span>
          <div className="choices segmented">
            {(Object.keys(MAPS) as MapId[]).map((map) => (
              <button
                key={map}
                className={settings.map === map ? "selected" : ""}
                onClick={() => onChange({ ...settings, map })}
              >
                {MAPS[map].label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="row">
        <span>Difficulty</span>
        <div className="choices segmented">
          {(Object.keys(DIFFICULTY) as Difficulty[]).map((key) => (
            <button
              key={key}
              className={settings.difficulty === key ? "selected" : ""}
              onClick={() => onChange({ ...settings, difficulty: key })}
            >
              {DIFFICULTY[key].label}
            </button>
          ))}
        </div>
      </div>
      {settings.mode === "timed" && (
        <div className="row">
          <span>Session length</span>
          <div className="choices segmented">
            {DURATIONS.map((duration) => (
              <button
                key={duration}
                className={settings.duration === duration ? "selected" : ""}
                onClick={() => onChange({ ...settings, duration })}
              >
                {duration / 60} min
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const LINKS = [
  ["GitHub", "https://github.com/debarunlahiri/"],
  ["LinkedIn", "https://www.linkedin.com/in/debarun-lahiri-a67875126/"],
];

function Credits() {
  return (
    <footer className="credits">
      <span>Developed by Debarun Lahiri</span>
      {LINKS.map(([label, url]) => (
        <a key={label} href={url} target="_blank" rel="noopener noreferrer">
          {label}
        </a>
      ))}
    </footer>
  );
}

export function MainMenu({
  settings,
  onChange,
  onPlay,
  best,
  error,
}: SettingsProps & { onPlay: () => void; best: number; error: string }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(false);
  const sniper = settings.mode === "sniper";

  return (
    <div className={sniper ? "screen sniper-menu" : "screen"}>
      <h1>GHOSTLINE</h1>
      <p className="tagline">
        {settings.mode === "sniper"
          ? "Take out the goons from your rooftop with a sniper and an assault rifle, spare the civilians, and do not get seen."
          : settings.mode === "freeroam"
            ? `${(MAPS[settings.map] ?? MAPS.district).blurb} Every sector you clear brings tougher enemies.`
            : `${settings.duration / 60} minute session in the training bay. Clear sectors before time runs out.`}
      </p>
      {error ? <p className="error">{error}</p> : null}
      <MatchOptions settings={settings} onChange={onChange} />
      {sniper && (
        <SniperSetup
          setup={settings.sniper}
          onChange={(setup) => onChange({ ...settings, sniper: setup })}
        />
      )}
      <div className="actions menu-actions">
        <button className="primary" onClick={onPlay} disabled={Boolean(error)}>
          <FontAwesomeIcon icon={faPlay} />{" "}
          {sniper ? "Start mission" : "Start session"}
        </button>
        <button onClick={() => setOpen(true)}>
          <FontAwesomeIcon icon={faGear} /> Settings
        </button>
      </div>
      <p className="best">
        <FontAwesomeIcon icon={faTrophy} /> Best score: {formatNumber(best)}
      </p>
      <button className="version" onClick={() => setNotes(true)}>
        v{VERSION} · Patch notes
      </button>
      <Credits />
      {notes && <PatchNotes onClose={() => setNotes(false)} />}
      {open && (
        <SettingsDialog
          settings={settings}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export function PauseScreen({
  settings,
  onChange,
  onResume,
  onRestart,
  onQuit,
}: SettingsProps & {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  const [open, setOpen] = useState(false);
  const touch = useTouch();

  return (
    <div className="screen paused" onClick={onResume}>
      <h2>PAUSED</h2>
      <button className="resume">
        {touch ? (
          "Tap to resume"
        ) : (
          <>
            <kbd>F</kbd> Click to resume
          </>
        )}
      </button>
      <div className="actions" onClick={(event) => event.stopPropagation()}>
        <button onClick={() => setOpen(true)}>
          <FontAwesomeIcon icon={faGear} /> Settings
        </button>
        <button onClick={onRestart}>
          <FontAwesomeIcon icon={faRotateRight} /> Restart
        </button>
        <button onClick={onQuit}>
          <FontAwesomeIcon icon={faHouse} /> Main menu
        </button>
      </div>
      {open && (
        <SettingsDialog
          settings={settings}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export function Results({
  hud,
  best,
  newBest,
  restartKey,
  onRestart,
  onQuit,
}: {
  hud: HudState;
  best: number;
  newBest: boolean;
  restartKey: string;
  onRestart: () => void;
  onQuit: () => void;
}) {
  const [sharing, setSharing] = useState(false);
  const touch = useTouch();
  const accuracy = hud.shots ? Math.round((hud.hits / hud.shots) * 100) : 0;
  const headshotRate = hud.hits
    ? Math.round((hud.headshots / hud.hits) * 100)
    : 0;
  const { sniper } = hud;
  const stats = [
    sniper ? ["Civilians hit", sniper.civiliansHit] : ["Sector", hud.sector],
    ["Kills", formatNumber(hud.kills)],
    ["Accuracy", `${accuracy}%`],
    ["Headshot rate", `${headshotRate}%`],
    ...(sniper ? [["Longest kill", `${sniper.longest} m`]] : []),
    ["Best", formatNumber(best)],
  ];

  return (
    <div className={hud.won ? "screen victory" : "screen"}>
      <h2>
        {hud.won
          ? sniper
            ? "MISSION COMPLETE"
            : "CONGRATULATIONS"
          : hud.health === 0
            ? "YOU WENT DOWN"
            : sniper
              ? "OUT OF AMMO"
              : "SESSION COMPLETE"}
      </h2>
      {hud.won && (
        <p className="tagline">
          {sniper ? "Every goon is down." : "You have cleared all sectors."}
        </p>
      )}
      {hud.mode === "freeroam" && (
        <p className="tagline">Survived {formatClock(hud.elapsed)}</p>
      )}
      <p className="final">{formatNumber(hud.score)}</p>
      {newBest && <p className="new-best">New personal best</p>}
      {hud.dev && (
        <p className="tagline">Dev tools used: this score is not saved.</p>
      )}
      <dl>
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="actions">
        {hud.won && !hud.dev && !sniper ? (
          <button className="primary" onClick={() => setSharing(true)}>
            <FontAwesomeIcon icon={faShareNodes} /> Share
          </button>
        ) : (
          <button className="primary" onClick={onRestart}>
            <FontAwesomeIcon icon={faRotateRight} /> Play again
            {!touch && ` (${keyName(restartKey)})`}
          </button>
        )}
        <button onClick={onQuit}>
          <FontAwesomeIcon icon={faHouse} /> Main menu
        </button>
      </div>
      {sharing && (
        <ShareDialog
          stats={{
            score: hud.score,
            kills: hud.kills,
            accuracy,
            headshots: headshotRate,
            time: formatClock(hud.elapsed),
            seconds: Math.floor(hud.elapsed),
          }}
          onClose={() => setSharing(false)}
        />
      )}
      <p className="version">v{VERSION}</p>
      <Credits />
    </div>
  );
}
