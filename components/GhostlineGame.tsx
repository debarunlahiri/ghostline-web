"use client";

import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_SETTINGS,
  INITIAL_HUD,
  type HudState,
  type Settings,
} from "@/game/config";
import { loadBindings } from "@/game/controls";
import { Game } from "@/game/Game";
import Hud from "./Hud";
import { MainMenu, PauseScreen, Results } from "./Menus";
import TouchControls from "./TouchControls";
import { useMedia, useTouch } from "./useTouch";

config.autoAddCss = false;

const SETTINGS_KEY = "ghostline.settings";
// One-minute timed rounds and the district keep their original keys so earlier
// best scores survive.
const bestKey = ({ mode, map, difficulty, duration }: Settings) =>
  mode === "freeroam"
    ? `ghostline.best.${difficulty}.freeroam${map === "district" ? "" : `.${map}`}`
    : `ghostline.best.${difficulty}${duration === 60 ? "" : `.${duration}`}`;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the game works without it.
  }
}

export default function GhostlineGame() {
  const stage = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [error, setError] = useState("");
  const touch = useTouch();
  const upright = useMedia("(orientation: portrait)");

  useEffect(() => {
    if (!stage.current) return;
    try {
      game.current = new Game(stage.current, setHud);
    } catch (cause) {
      console.error(cause);
      setError(
        "Ghostline needs WebGL. Enable hardware acceleration and reload.",
      );
      return;
    }

    let saved = DEFAULT_SETTINGS;
    try {
      saved = {
        ...DEFAULT_SETTINGS,
        ...JSON.parse(read(SETTINGS_KEY) ?? "{}"),
      };
    } catch {
      // Ignore a corrupt entry.
    }
    saved = { ...saved, bindings: loadBindings(saved.bindings) };
    setSettings(saved);
    game.current.updateSettings(saved);
    setBest(Number(read(bestKey(saved))) || 0);

    return () => {
      game.current?.dispose();
      game.current = null;
    };
  }, []);

  useEffect(() => {
    if (hud.phase !== "over") return;
    const previous = Number(read(bestKey(settings))) || 0;
    setNewBest(hud.score > previous);
    setBest(Math.max(previous, hud.score));
    if (hud.score > previous) write(bestKey(settings), String(hud.score));
    // Only the transition into "over" should record a score.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hud.phase]);

  const changeSettings = (next: Settings) => {
    setSettings(next);
    game.current?.updateSettings(next);
    write(SETTINGS_KEY, JSON.stringify(next));
    setBest(Number(read(bestKey(next))) || 0);
  };

  const inRound = hud.phase === "warmup" || hud.phase === "live";
  const turnPhone = touch && upright && inRound;

  useEffect(() => {
    if (turnPhone && !hud.paused) game.current?.pause();
  }, [turnPhone, hud.paused]);

  /** Fills the screen and turns it sideways, where the browser allows. */
  const fillScreen = async () => {
    if (!touch) return;
    try {
      await document.documentElement.requestFullscreen?.();
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (to: "landscape") => Promise<void>;
      };
      await orientation.lock?.("landscape");
    } catch {
      // iPhones allow neither; the player turns the phone instead.
    }
  };

  const play = () => {
    game.current?.start();
    void fillScreen();
  };
  const resume = () => {
    game.current?.resume();
    void fillScreen();
  };

  return (
    <main className={touch ? "app on-touch" : "app"}>
      <div ref={stage} className="stage" />
      {inRound && <Hud
          hud={hud}
          crosshair={{
            colour: settings.crosshair,
            size: settings.crosshairSize,
            dot: settings.crosshairDot,
          }}
          showFps={settings.showFps}
          bindings={settings.bindings}
        />}
      {touch && inRound && !hud.paused && game.current && (
        <TouchControls game={game.current} hud={hud} />
      )}
      {inRound && hud.paused && (
        <PauseScreen
          onResume={resume}
          onRestart={play}
          onQuit={() => game.current?.quit()}
          settings={settings}
          onChange={changeSettings}
        />
      )}
      {turnPhone && (
        <div className="screen rotate">
          <h2>TURN YOUR PHONE</h2>
          <p>Ghostline plays sideways.</p>
          <button onClick={() => game.current?.quit()}>Main menu</button>
        </div>
      )}
      {hud.phase === "menu" && (
        <MainMenu
          settings={settings}
          onChange={changeSettings}
          onPlay={play}
          best={best}
          error={error}
        />
      )}
      {hud.phase === "over" && (
        <Results
          hud={hud}
          best={best}
          newBest={newBest}
          restartKey={settings.bindings.restart}
          onRestart={play}
          onQuit={() => game.current?.quit()}
        />
      )}
      {/* Only before a round starts and after it ends. */}
      {(hud.phase === "menu" || hud.phase === "over") && (
        <a
          className="powered"
          href="https://lambrk.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          Powered by <strong>Lambrk</strong>
        </a>
      )}
    </main>
  );
}
