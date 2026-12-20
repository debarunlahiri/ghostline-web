import {
  DIFFICULTY,
  DURATIONS,
  QUALITY,
  type Quality,
  type Difficulty,
  type HudState,
  type Mode,
  type Settings,
} from "@/game/config";
import Controls from "./Controls";

const MODES: Record<Mode, string> = {
  freeroam: "Free roam",
  timed: "Timed session",
};

const formatClock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

interface SettingsProps {
  settings: Settings;
  onChange: (settings: Settings) => void;
}

function SettingsPanel({
  settings,
  onChange,
  lockDifficulty,
}: SettingsProps & { lockDifficulty?: boolean }) {
  return (
    <div className="settings">
      {!lockDifficulty && (
        <div className="row">
          <span>Mode</span>
          <div className="choices">
            {(Object.keys(MODES) as Mode[]).map((mode) => (
              <button
                key={mode}
                className={settings.mode === mode ? "selected" : ""}
                onClick={() => onChange({ ...settings, mode })}
              >
                {MODES[mode]}
              </button>
            ))}
          </div>
        </div>
      )}
      {!lockDifficulty && (
        <div className="row">
          <span>Difficulty</span>
          <div className="choices">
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
      )}
      {!lockDifficulty && settings.mode === "timed" && (
        <div className="row">
          <span>Session length</span>
          <div className="choices">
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
      <div className="row">
        <span>Graphics</span>
        <div className="choices">
          {(Object.keys(QUALITY) as Quality[]).map((quality) => (
            <button
              key={quality}
              className={settings.quality === quality ? "selected" : ""}
              onClick={() => onChange({ ...settings, quality })}
            >
              {QUALITY[quality].label}
            </button>
          ))}
        </div>
      </div>
      <label className="row">
        <span>Sensitivity {settings.sensitivity.toFixed(2)}</span>
        <input
          type="range"
          min={0.2}
          max={3}
          step={0.05}
          value={settings.sensitivity}
          onChange={(event) =>
            onChange({ ...settings, sensitivity: Number(event.target.value) })
          }
        />
      </label>
      <label className="row">
        <span>Volume {Math.round(settings.volume * 100)}%</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.volume}
          onChange={(event) =>
            onChange({ ...settings, volume: Number(event.target.value) })
          }
        />
      </label>
      <label className="row">
        <span>Crosshair colour</span>
        <input
          type="color"
          value={settings.crosshair}
          onChange={(event) =>
            onChange({ ...settings, crosshair: event.target.value })
          }
        />
      </label>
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
  return (
    <div className="screen">
      <h1>GHOSTLINE</h1>
      <p className="tagline">
        {settings.mode === "freeroam"
          ? "Roam the district and survive. Every sector you clear brings tougher enemies."
          : `${settings.duration / 60} minute session in the training bay. Clear sectors before time runs out.`}
      </p>
      {error ? <p className="error">{error}</p> : null}
      <SettingsPanel settings={settings} onChange={onChange} />
      <button className="primary" onClick={onPlay} disabled={Boolean(error)}>
        Start session
      </button>
      <p className="best">Best score: {best}</p>
      <Controls />
      <Credits />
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
  return (
    <div className="screen paused" onClick={onResume}>
      <h2>PAUSED</h2>
      <button className="resume">
        <kbd>F</kbd> Click to resume
      </button>
      <div className="pause-panel" onClick={(event) => event.stopPropagation()}>
        <SettingsPanel settings={settings} onChange={onChange} lockDifficulty />
        <div className="actions">
          <button onClick={onRestart}>Restart</button>
          <button onClick={onQuit}>Main menu</button>
        </div>
      </div>
    </div>
  );
}

export function Results({
  hud,
  best,
  newBest,
  onRestart,
  onQuit,
}: {
  hud: HudState;
  best: number;
  newBest: boolean;
  onRestart: () => void;
  onQuit: () => void;
}) {
  const accuracy = hud.shots ? Math.round((hud.hits / hud.shots) * 100) : 0;
  const headshotRate = hud.hits
    ? Math.round((hud.headshots / hud.hits) * 100)
    : 0;
  const stats = [
    ["Sector", hud.sector],
    ["Kills", hud.kills],
    ["Accuracy", `${accuracy}%`],
    ["Headshot rate", `${headshotRate}%`],
    ["Best", best],
  ];

  return (
    <div className="screen">
      <h2>{hud.health === 0 ? "YOU WENT DOWN" : "SESSION COMPLETE"}</h2>
      {hud.mode === "freeroam" && (
        <p className="tagline">Survived {formatClock(hud.elapsed)}</p>
      )}
      <p className="final">{hud.score}</p>
      {newBest && <p className="new-best">New personal best</p>}
      <dl>
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="actions">
        <button className="primary" onClick={onRestart}>
          Play again (Y)
        </button>
        <button onClick={onQuit}>Main menu</button>
      </div>
      <Credits />
    </div>
  );
}
