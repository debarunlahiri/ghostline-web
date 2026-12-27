import { useRef, useState, type PointerEvent } from "react";
import type { HudState } from "@/game/config";
import type { Action } from "@/game/controls";
import type { Game } from "@/game/Game";

/** Thumb travel to the ring, in CSS pixels. */
const REACH = 56;
/** Past this share of the ring, pushing forward sprints. */
const SPRINT_AT = 1.3;

interface Stick {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  sprint: boolean;
}

/** Keeps getting a finger's events after it slides off what it first touched. */
const capture = (event: PointerEvent<HTMLElement>) => {
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // The finger has already gone.
  }
};

/**
 * Everything a phone or tablet plays with: a thumb stick on the left, dragging
 * anywhere else to look, and buttons for the rest.
 */
export default function TouchControls({
  game,
  hud,
}: {
  game: Game;
  hud: HudState;
}) {
  const [stick, setStick] = useState<Stick | null>(null);
  const held = useRef<Stick | null>(null);
  /** Where each looking finger was last. */
  const looking = useRef(new Map<number, { x: number; y: number }>());

  const lookStart = (event: PointerEvent<HTMLElement>) => {
    capture(event);
    looking.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  };
  const lookMove = (event: PointerEvent<HTMLElement>) => {
    const last = looking.current.get(event.pointerId);
    if (!last) return;
    game.touchLook(event.clientX - last.x, event.clientY - last.y);
    last.x = event.clientX;
    last.y = event.clientY;
  };
  const lookEnd = (event: PointerEvent<HTMLElement>) => {
    looking.current.delete(event.pointerId);
  };

  const moveStick = (next: Stick | null) => {
    held.current = next;
    setStick(next);
  };
  const stickStart = (event: PointerEvent<HTMLElement>) => {
    if (held.current) return;
    capture(event);
    // The stick appears wherever the thumb lands.
    moveStick({
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dx: 0,
      dy: 0,
      sprint: false,
    });
  };
  const stickMove = (event: PointerEvent<HTMLElement>) => {
    const from = held.current;
    if (!from || from.id !== event.pointerId) return;
    const dx = (event.clientX - from.x) / REACH;
    const dy = (event.clientY - from.y) / REACH;
    const length = Math.hypot(dx, dy);
    const sprint = length > SPRINT_AT && -dy > Math.abs(dx);
    const scale = 1 / Math.max(1, length);
    game.touchMove(dx * scale, -dy * scale, sprint);
    moveStick({ ...from, dx: dx * scale, dy: dy * scale, sprint });
  };
  const stickEnd = (event: PointerEvent<HTMLElement>) => {
    if (held.current?.id !== event.pointerId) return;
    game.touchMove(0, 0, false);
    moveStick(null);
  };

  const button = (
    action: Action,
    label: string,
    { count, on }: { count?: number; on?: boolean } = {},
  ) => {
    // The trigger finger can keep aiming while it fires.
    const drags = action === "fire";
    const up = (event: PointerEvent<HTMLElement>) => {
      if (drags) lookEnd(event);
      game.touchUp(action);
    };
    return (
      <button
        type="button"
        className={`touch-button touch-${action}${on ? " on" : ""}`}
        onPointerDown={(event) => {
          if (drags) lookStart(event);
          else capture(event);
          game.touchDown(action);
        }}
        onPointerMove={drags ? lookMove : undefined}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {label}
        {count !== undefined && <small>{count}</small>}
      </button>
    );
  };

  return (
    <div className="touch" onContextMenu={(event) => event.preventDefault()}>
      <div
        className="touch-look"
        onPointerDown={lookStart}
        onPointerMove={lookMove}
        onPointerUp={lookEnd}
        onPointerCancel={lookEnd}
      />
      <div
        className="touch-move"
        onPointerDown={stickStart}
        onPointerMove={stickMove}
        onPointerUp={stickEnd}
        onPointerCancel={stickEnd}
      />
      {stick ? (
        <div
          className={stick.sprint ? "stick sprint" : "stick"}
          style={{ left: stick.x, top: stick.y }}
        >
          <i
            style={{
              translate: `${stick.dx * REACH}px ${stick.dy * REACH}px`,
            }}
          />
        </div>
      ) : (
        <div className="stick idle">
          <i />
        </div>
      )}

      <button
        type="button"
        className="touch-pause"
        onClick={() => game.pause()}
      >
        ❚❚
      </button>

      {hud.sniper ? (
        <div className="touch-pad">
          {button("fire", "FIRE")}
          {button("aim", "SCOPE", { on: hud.ads })}
          {button("sprint", "BREATH")}
          {button("jump", "JUMP")}
          {button("crouch", "CROUCH")}
          {button("prone", "PRONE")}
          {button("reload", "RELOAD")}
          {button("lastWeapon", "SWAP")}
          {button("zoomIn", "ZOOM+")}
          {button("zoomOut", "ZOOM−")}
          {button("zeroUp", "ZERO+")}
          {button("zeroDown", "ZERO−")}
        </div>
      ) : (
        <div className="touch-pad">
          {button("fire", "FIRE")}
          {button("aim", "AIM", { on: hud.ads })}
          {button("jump", "JUMP")}
          {button("crouch", "CROUCH")}
          {button("reload", "RELOAD")}
          {button("grenade", "NADE", { count: hud.grenades })}
          {button("melee", "MELEE")}
          {button("prone", "PRONE")}
          {button("plate", "PLATE", { count: hud.plates })}
          {hud.juggernaut ? (
            button("launcher", "LAUNCH", { count: hud.shells })
          ) : (
            <button
              type="button"
              className="touch-button touch-swap"
              onPointerDown={() => game.cycleWeapon(1)}
            >
              SWAP
            </button>
          )}
        </div>
      )}
    </div>
  );
}
