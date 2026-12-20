"use client";

import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_SETTINGS,
  INITIAL_HUD,
  type HudState,
  type Settings,
} from "@/game/config";
import { Game } from "@/game/Game";
import Hud from "./Hud";
import { MainMenu, PauseScreen, Results } from "./Menus";

const SETTINGS_KEY = "ghostline.settings";
// One-minute timed rounds keep the original key so earlier best scores survive.
const bestKey = ({ mode, difficulty, duration }: Settings) =>
  mode === "freeroam"
    ? `ghostline.best.${difficulty}.freeroam`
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

  const play = () => game.current?.start();
  const inRound = hud.phase === "warmup" || hud.phase === "live";

  return (
    <main className="app">
      <div ref={stage} className="stage" />
      {inRound && <Hud hud={hud} crosshair={settings.crosshair} />}
      {inRound && hud.paused && (
        <PauseScreen
          onResume={() => game.current?.resume()}
          onRestart={play}
          onQuit={() => game.current?.quit()}
          settings={settings}
          onChange={changeSettings}
        />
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
          onRestart={play}
          onQuit={() => game.current?.quit()}
        />
      )}
    </main>
  );
}
