import { faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { keyName, type Bindings } from "@/game/controls";
import { loadoutFor, WEAPONS, type WeaponId } from "@/game/arsenal";
import { ARMOUR, LOW_HEALTH, starScores, type HudState } from "@/game/config";
import { COMBO_SECONDS } from "@/game/director";
import { formatNumber } from "@/game/format";
import Crosshair, { type CrosshairStyle } from "./Crosshair";
import Scope from "./Scope";
import SniperHud from "./SniperHud";

/** A plate carrier's armour insert: clipped top corners and a ridge. */
function PlateIcon({ on }: { on: boolean }) {
  return (
    <svg className={on ? "plate on" : "plate"} viewBox="0 0 16 20" aria-hidden>
      <path d="M4 1H12L15 6V18L13.5 19H2.5L1 18V6Z" />
      <path className="ridge" d="M4 7H12M4 14H12" />
    </svg>
  );
}

/** A frag grenade: body, fuse, lever and pull ring. */
function GrenadeIcon() {
  return (
    <svg className="grenade-icon" viewBox="0 0 20 24" aria-hidden>
      <path d="M9 8C13.7 8 16.5 11.2 16.5 15.5S13.7 23 9 23 1.5 19.8 1.5 15.5 4.3 8 9 8Z" />
      <path d="M6 4H12V8H6Z" />
      <path d="M11 3H14L18 12L16 13L12 6H11Z" />
      <path className="ring" d="M6 5A2.6 2.6 0 1 1 5.9 4.9" />
      <path className="ridge" d="M2 13.5H16M2 18H16M9 9V22" />
    </svg>
  );
}

/**
 * Side views of the weapons, muzzle to the left, in a 120 by 40 box. `body` is
 * the filled outline, part by part, and `detail` the lines drawn over it.
 */
const ICONS: Record<WeaponId, { body: string; detail: string }> = {
  rifle: {
    body: [
      "M2 14h8v6H2zM10 16h14v2H10zM24 16V9h3l2 4h27v9H28l-4-3z",
      "M56 11h26l4 3v7l-3 2H56zM60 11V9h3V6l2-2h10l3 2v3h3v2z",
      "M58 23h11l1 7 4 7-10 2-4-7zM75 23h8l5 13h-8z",
      "M86 14h8v4h-8zM94 13h14l8-1v18h-6l-8-9h-8z",
    ].join(""),
    detail:
      "M31 15h5M39 15h5M47 15h5M29 19h25M65 7h8M57 15h28M62 26l2 8M69 23q0 6 6 5M99 17h12",
  },
  smg: {
    body: [
      "M16 14h6v5h-6zM22 15h8v3h-8z",
      "M30 12h5V8h3v4h33V7h5v5h6l3 3v7H30z",
      "M48 22h9q-1 9-7 16l-8-2q6-6 6-14zM68 22h9l5 13h-8z",
      "M82 13h23v15h-6v-9l-4-2H82z",
    ].join(""),
    detail:
      "M35 16h16M35 19h16M60 15h14v3H60zM53 25q-1 6-5 10M61 22q0 7 8 5M86 15h15",
  },
  shotgun: {
    body: [
      "M4 12h70v4H4zM6 10h3v2H6zM14 17h60v3H14z",
      "M28 16h24v7l-2 1H30l-2-1z",
      "M72 11h18l4 3v9H72z",
      "M94 14l8 2 14-1v15h-5l-16-6z",
    ].join(""),
    detail:
      "M32 17v6M36 17v6M40 17v6M44 17v6M48 17v6M76 15h10v4H76zM78 23q1 7 11 4l1-4M112 17v11",
  },
  sniper: {
    body: [
      "M2 17h9v6H2zM11 19h37v2H11z",
      "M46 17h38l4 2v6l-3 2H46z",
      "M46 6h8l3 2h19l3-3h8v10h-8l-3-2H57l-3 1h-8zM60 13h4v4h-4zM72 13h4v4h-4z",
      "M60 27h11l-1 8h-9zM80 27h7l3 11h-8z",
      "M88 19l8-3h14l7-1v19h-6l-9-9H88z",
    ].join(""),
    detail:
      "M50 7v7M83 6v9M66 8V6h5v2M80 21l6 6M32 21l-6 16M36 21l6 16M24 37h5M40 37h5M97 19h14",
  },
  pistol: {
    body: [
      "M34 9h3V7h3v2h36V7h4v2h5l1 2v8H34z",
      "M38 19h46l1 3-3 2 6 14H74l-6-14H56l-4-2H38z",
    ].join(""),
    detail:
      "M76 11v6M79 11v6M82 11v6M50 12h16v4H50zM58 24q0 8 10 6l1-2M63 22q-1 4 2 5M76 27l5 9M40 21h10",
  },
  minigun: {
    body: [
      "M4 11h52v3H4zM4 18h52v3H4zM4 25h52v3H4z",
      "M10 9h5v21h-5zM34 9h5v21h-5z",
      "M54 9h8l3-2h28l4 4v18l-4 3H62l-8-3z",
      "M66 7V2h24v5h-4V5H70v2zM68 32h22v7H68zM97 13h13v4h-6v10h8v4H97z",
    ].join(""),
    detail:
      "M62 9v23M72 13h18M72 17h18M72 21h18M93 11v18M72 34v3M76 34v3M80 34v3M84 34v3",
  },
};

export default function Hud({
  hud,
  crosshair,
  showFps,
  bindings,
}: {
  hud: HudState;
  crosshair: CrosshairStyle;
  showFps: boolean;
  bindings: Bindings;
}) {
  const roaming = hud.mode === "freeroam";
  const seconds = roaming ? Math.floor(hud.elapsed) : Math.ceil(hud.timeLeft);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const stars = starScores(hud.duration);
  const progress = Math.min(1, hud.score / stars[2]);
  const bars = Math.ceil(hud.health / 5);

  if (hud.sniper) {
    return (
      <SniperHud
        hud={hud}
        sniper={hud.sniper}
        showFps={showFps}
        bindings={bindings}
      />
    );
  }

  return (
    <div className="hud">
      {hud.health > 0 && hud.health <= LOW_HEALTH && (
        <div
          className="danger"
          style={{ animationPlayState: hud.paused ? "paused" : "running" }}
        />
      )}

      {hud.cleared && (
        <div
          className="cleared"
          style={{ animationPlayState: hud.paused ? "paused" : "running" }}
        >
          <h2 style={{ animationPlayState: hud.paused ? "paused" : "running" }}>
            SECTOR 10 CLEARED
          </h2>
          <p>Every sector is down. Time to party.</p>
        </div>
      )}
      {hud.juggernaut && <div className="suit" />}

      {showFps && hud.fps > 0 && <div className="fps">{hud.fps} FPS</div>}

      {hud.ads && WEAPONS[hud.weapon].scope && <Scope />}

      {!hud.ads && (
        <Crosshair
          {...crosshair}
          gap={hud.spread}
          brackets={hud.weapon === "shotgun"}
        />
      )}

      {hud.hitMarker.id > 0 && (
        <div
          key={hud.hitMarker.id}
          className={`hit-marker ${hud.hitMarker.kind}`}
        >
          <i />
          <i />
        </div>
      )}

      {hud.damage.id > 0 && (
        <div key={`d${hud.damage.id}`} className="damage">
          <div
            className="damage-arc"
            style={{ transform: `rotate(${hud.damage.angle}rad)` }}
          />
        </div>
      )}

      {/* A page updated while open can still hold data from before this existed. */}
      {hud.blast && hud.blast.id > 0 && (
        <p key={`b${hud.blast.id}`} className="blast">
          GRENADE
          {hud.blast.armour > 0 && (
            <b className="armour">−{hud.blast.armour}</b>
          )}
          {hud.blast.health > 0 && <b>−{hud.blast.health}</b>}
        </p>
      )}

      {hud.phase === "warmup" && (
        <div className="banner">Walk through the ring to start the clock</div>
      )}

      {hud.announce.id > 0 && (
        <div key={`a${hud.announce.id}`} className="announce">
          <strong>{hud.announce.title}</strong>
          <span>{hud.announce.detail}</span>
        </div>
      )}

      {hud.feed.id > 0 && (
        <div key={`f${hud.feed.id}`} className="feed">
          {hud.feed.text}
        </div>
      )}

      {hud.threat !== null && (
        <div
          className="threat"
          style={{ transform: `rotate(${hud.threat}rad)` }}
        >
          <i>!</i>
        </div>
      )}

      {hud.boss > 0 && (
        <div className="boss">
          <span>JUGGERNAUT</span>
          <div>
            <i style={{ width: `${hud.boss * 100}%` }} />
          </div>
        </div>
      )}

      <div className="sector">
        <strong>SECTOR {hud.sector}</strong>
        <span>
          {hud.sectorKills} / {hud.quota} eliminated
        </span>
        <div className="progress">
          <i
            style={{
              width: `${Math.min(1, hud.sectorKills / hud.quota) * 100}%`,
            }}
          />
        </div>
      </div>

      {hud.combo > 1 && (
        // Keyed by the kill count, so every kill replays it, even at the cap.
        <div key={`c${hud.kills}`} className={`combo combo-${hud.combo}`}>
          <strong>x{hud.combo}</strong>
          <span>COMBO</span>
          {/* Drains over the time left to chain the next kill. */}
          <i
            style={{
              animationDuration: `${COMBO_SECONDS}s`,
              animationPlayState: hud.paused ? "paused" : "running",
            }}
          />
        </div>
      )}

      <div className="health">
        <svg viewBox="0 0 24 60" aria-hidden="true">
          <circle cx="12" cy="6" r="5" />
          <path d="M5 13h14l3 18h-4l-2-10v12l2 25h-5l-1-21-1 21H6l2-25V21L6 31H2z" />
        </svg>
        <div className="vitals">
          <p className="vital armour">
            <FontAwesomeIcon icon={faShieldHalved} /> ARMOUR
            <b>{hud.armour}</b>
          </p>
          <div className="armour-bar">
            {Array.from({ length: ARMOUR.max / ARMOUR.plate }, (_, i) => (
              <span key={i}>
                <i
                  style={{
                    width: `${Math.min(1, Math.max(0, hud.armour / ARMOUR.plate - i)) * 100}%`,
                  }}
                />
              </span>
            ))}
          </div>
          <div className="pouch">
            <span>SPARE PLATES</span>
            <span className="pips">
              {Array.from({ length: ARMOUR.carry }, (_, i) => (
                <PlateIcon key={i} on={i < hud.plates} />
              ))}
            </span>
          </div>
          {/* Its line is always there, so nothing shifts when it appears. */}
          <p className="prompt">
            {hud.plates > 0 && hud.armour < ARMOUR.max && (
              <>
                Press <kbd>{keyName(bindings.plate)}</kbd> to insert
              </>
            )}
          </p>
          <p className="vital">HEALTH</p>
          <p>
            <strong>{hud.health}</strong> / 100
          </p>
          <div className="bars">
            {Array.from({ length: 20 }, (_, i) => (
              <i key={i} className={i < bars ? "on" : ""} />
            ))}
          </div>
        </div>
      </div>

      <div className="score">
        <p className="clock">{clock}</p>
        <strong>{formatNumber(hud.score)}</strong>
        <span>POINTS</span>
        {!roaming && (
          <>
            <div className="stars">
              {stars.map((target, i) => (
                <i
                  key={i}
                  className={hud.score >= target ? "earned" : ""}
                  data-big={i === 1}
                >
                  ★
                </i>
              ))}
            </div>
            <div className="progress">
              <i style={{ width: `${progress * 100}%` }} />
            </div>
          </>
        )}
      </div>

      <div className="weapon">
        <p className="hint">
          QUICK RESTART <kbd>{keyName(bindings.restart)}</kbd>
        </p>
        <ul className="slots">
          {loadoutFor(hud.sector).map((id, i) => (
            <li key={id} className={id === hud.weapon ? "active" : ""}>
              {WEAPONS[id].short} <span>{i + 1}</span>
            </li>
          ))}
        </ul>
        <p className="name">{WEAPONS[hud.weapon].name}</p>
        <div className="ammo">
          <p>
            <strong className={hud.ammo <= hud.mag * 0.25 ? "low" : ""}>
              {hud.juggernaut ? "∞" : hud.ammo}
            </strong>{" "}
            {!hud.juggernaut && `/ ${hud.mag}`}
            {!hud.juggernaut && hud.reserve >= 0 && (
              <span className="reserve"> · {hud.reserve}</span>
            )}
          </p>
          <svg viewBox="0 0 120 40" aria-hidden="true">
            <path d={ICONS[hud.weapon].body} />
            <path className="detail" d={ICONS[hud.weapon].detail} />
          </svg>
        </div>
        <p className="grenades">
          <GrenadeIcon />
          GRENADES {hud.grenades} <kbd>{keyName(bindings.grenade)}</kbd>
        </p>
        {hud.juggernaut && (
          <p className="grenades">
            LAUNCHER {hud.shells} <kbd>{keyName(bindings.launcher)}</kbd>
          </p>
        )}
        {hud.reloading && <p className="reloading">RELOADING…</p>}
        {hud.plating > 0 && (
          <p className="reloading">
            INSERTING PLATE {Math.round(hud.plating * 100)}%
          </p>
        )}
      </div>
    </div>
  );
}
