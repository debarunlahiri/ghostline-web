import { faShieldHalved } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { keyName, type Bindings } from "@/game/controls";
import { loadoutFor, WEAPONS, type WeaponId } from "@/game/arsenal";
import { ARMOUR, LOW_HEALTH, starScores, type HudState } from "@/game/config";
import { COMBO_SECONDS } from "@/game/director";
import { formatNumber } from "@/game/format";
import Crosshair, { type CrosshairStyle } from "./Crosshair";

const ICONS: Record<WeaponId, string> = {
  rifle:
    "M2 14h22v-3h16V6h18v5h24v3h36v18l-22-10H80l-4 6H66l4 15H58l-5-17H24v-4H2z",
  smg: "M22 12h58v-4h8v4h10v8H74l8 16h-9l-8-16h-9l-3 20H43l1-20H34v-4H22z",
  shotgun: "M2 13h70v-2h16l30 8v13l-28-9H74l-4 8h-7l3-8H52v4H20v-4H32v-3H2z",
  sniper:
    "M2 19h36v-5h8v-3h-6V4h34v7h-6v3h18l32 6v14l-28-9H76l5 13h-9l-6-13H38v-3H2z",
  pistol: "M36 8h50v12H68l-3 6h-9l-2-6h-4l5 19H42L36 17z",
  minigun:
    "M2 10h52v4H2zM2 18h52v4H2zM2 26h52v4H2zM54 7h30V3h22v4h12v26H96l4 7H86l-3-7H70v7H58v-7h-4z",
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

      {hud.ads && WEAPONS[hud.weapon].scope && (
        <div className="scope">
          <i />
          <i />
        </div>
      )}

      {!hud.ads && (
        <Crosshair {...crosshair} gap={hud.spread} />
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
          {hud.blast.armour > 0 && <b className="armour">−{hud.blast.armour}</b>}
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
                <i key={i} className={i < hud.plates ? "on" : ""} />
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
            <path d={ICONS[hud.weapon]} />
          </svg>
        </div>
        <p className="grenades">
          GRENADES {hud.grenades} <kbd>{keyName(bindings.grenade)}</kbd>
        </p>
        {hud.weapon === "rifle" && (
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
