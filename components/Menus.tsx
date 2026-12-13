import { DIFFICULTY, DURATIONS, type Difficulty, type HudState, type Settings } from "@/game/config";

interface SettingsProps {
  settings: Settings;
  onChange: (settings: Settings) => void;
}

function SettingsPanel({ settings, onChange, lockDifficulty }: SettingsProps & { lockDifficulty?: boolean }) {
  return (
    <div className="settings">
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
      {!lockDifficulty && (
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
      <label className="row">
        <span>Sensitivity {settings.sensitivity.toFixed(2)}</span>
        <input
          type="range"
          min={0.2}
          max={3}
          step={0.05}
          value={settings.sensitivity}
          onChange={(event) => onChange({ ...settings, sensitivity: Number(event.target.value) })}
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
          onChange={(event) => onChange({ ...settings, volume: Number(event.target.value) })}
        />
      </label>
      <label className="row">
        <span>Crosshair colour</span>
        <input
          type="color"
          value={settings.crosshair}
          onChange={(event) => onChange({ ...settings, crosshair: event.target.value })}
        />
      </label>
    </div>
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
        {settings.duration / 60} minute session. Clear the training bay with any of five weapons.
      </p>
      {error ? <p className="error">{error}</p> : null}
      <SettingsPanel settings={settings} onChange={onChange} />
      <button className="primary" onClick={onPlay} disabled={Boolean(error)}>
        Start session
      </button>
      <p className="best">Best score: {best}</p>
      <p className="controls">
        WASD move · Shift sprint · Ctrl walk · C crouch, or slide while sprinting · Q/E lean · Space jump · Left click fire · Right click aim · R reload · 1–5 or wheel
        switch · X last weapon · Y restart · Esc pause
      </p>
    </div>
  );
}

export function PauseScreen({
  settings,
  onChange,
  onResume,
  onRestart,
  onQuit,
}: SettingsProps & { onResume: () => void; onRestart: () => void; onQuit: () => void }) {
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
  const headshotRate = hud.hits ? Math.round((hud.headshots / hud.hits) * 100) : 0;
  const stats = [
    ["Kills", hud.kills],
    ["Accuracy", `${accuracy}%`],
    ["Headshot rate", `${headshotRate}%`],
    ["Best", best],
  ];

  return (
    <div className="screen">
      <h2>{hud.health === 0 ? "YOU WENT DOWN" : "SESSION COMPLETE"}</h2>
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
    </div>
  );
}
