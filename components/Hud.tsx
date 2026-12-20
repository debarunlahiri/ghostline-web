import { loadoutFor, WEAPONS, type WeaponId } from "@/game/arsenal";
import { starScores, type HudState } from "@/game/config";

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
}: {
  hud: HudState;
  crosshair: string;
}) {
  const roaming = hud.mode === "freeroam";
  const seconds = roaming ? Math.floor(hud.elapsed) : Math.ceil(hud.timeLeft);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const stars = starScores(hud.duration);
  const progress = Math.min(1, hud.score / stars[2]);
  const bars = Math.ceil(hud.health / 5);

  return (
    <div className="hud">
      {hud.ads && WEAPONS[hud.weapon].scope && (
        <div className="scope">
          <i />
          <i />
        </div>
      )}

      {!hud.ads && (
        <div className="crosshair" style={{ color: crosshair }}>
          {["top", "right", "bottom", "left"].map((side) => (
            <i
              key={side}
              className={side}
              style={{ ["--gap" as string]: `${hud.spread}px` }}
            />
          ))}
          <b />
        </div>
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
        {hud.combo > 1 && <em>COMBO x{hud.combo}</em>}
      </div>

      <div className="health">
        <svg viewBox="0 0 24 60" aria-hidden="true">
          <circle cx="12" cy="6" r="5" />
          <path d="M5 13h14l3 18h-4l-2-10v12l2 25h-5l-1-21-1 21H6l2-25V21L6 31H2z" />
        </svg>
        <div>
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
        <strong>{hud.score}</strong>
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
          QUICK RESTART <kbd>Y</kbd>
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
              {hud.ammo}
            </strong>{" "}
            / {hud.mag}
            {hud.reserve >= 0 && (
              <span className="reserve"> · {hud.reserve}</span>
            )}
          </p>
          <svg viewBox="0 0 120 40" aria-hidden="true">
            <path d={ICONS[hud.weapon]} />
          </svg>
        </div>
        <p className="grenades">
          GRENADES {hud.grenades} <kbd>G</kbd>
        </p>
        {hud.reloading && <p className="reloading">RELOADING…</p>}
      </div>
    </div>
  );
}
