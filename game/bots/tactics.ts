import * as THREE from "three";
import { hasLineOfSight } from "./sight";
import type { BotWorld } from "./types";

/** Head heights of a body crouched and standing, before its size. */
const DUCKED = 0.9;
const UPRIGHT = 1.55;

/** Whether the player could see a head at this height above the point. */
function exposed(
  point: THREE.Vector3,
  height: number,
  world: BotWorld,
): boolean {
  const head = point.clone();
  head.y += height;
  return hasLineOfSight(head, world.eye, world.solids);
}

/**
 * Somewhere to get out of the player's sight that can really be run to. It looks
 * close by first, then further. Cover low enough to shoot over is preferred, and
 * so is not running toward the player.
 */
export function findCover(
  world: BotWorld,
  from: THREE.Vector3,
  size: number,
): THREE.Vector3 | null {
  const danger = from.distanceTo(world.playerFeet);
  for (const radius of [9, 18]) {
    const found: { point: THREE.Vector3; score: number }[] = [];
    for (let attempt = 0; attempt < 32; attempt++) {
      const point = world.nav.randomPointNear(from, radius);
      if (!point || point.distanceTo(world.playerFeet) < 4) continue;
      if (exposed(point, DUCKED * size, world)) continue;
      const closer = Math.max(0, danger - point.distanceTo(world.playerFeet));
      found.push({
        point,
        score:
          (exposed(point, UPRIGHT * size, world) ? 4 : 0) -
          point.distanceTo(from) * 0.6 -
          closer * 0.5,
      });
    }
    found.sort((a, b) => b.score - a.score);
    for (const { point } of found.slice(0, 3)) {
      const end = world.nav.path(from, point, true).at(-1)?.point;
      if (end && end.distanceTo(point) < 1) return point;
    }
  }
  return null;
}

/** The way it is from the player to a point, in radians. */
const bearing = (point: THREE.Vector3, world: BotWorld) =>
  Math.atan2(
    point.x - world.playerFeet.x,
    point.z - world.playerFeet.z,
  );

export interface PostWanted {
  from: THREE.Vector3;
  size: number;
  /** Distance it likes to fight from. */
  range: number;
  /** Come at the player from the side or behind. */
  flank: boolean;
  /** How much it values being above the player. */
  climb: number;
}

/**
 * A good place to fight from: a view of the player, something to duck behind,
 * height if it can be had, and an angle that no other enemy is already using.
 */
export function findPost(
  world: BotWorld,
  { from, size, range, flank, climb }: PostWanted,
): THREE.Vector3 | null {
  const current = bearing(from, world);
  const taken = world.bots
    .filter((bot) => !bot.dead && bot.position !== from)
    .map((bot) => ({ position: bot.position, angle: bearing(bot.position, world) }));
  let best: THREE.Vector3 | null = null;
  let bestScore = -Infinity;
  for (let attempt = 0; attempt < 24; attempt++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const angle =
      current +
      side * (flank ? 1 + Math.random() * 1.6 : Math.random() * 0.9);
    const reach = THREE.MathUtils.clamp(
      range * (0.7 + Math.random() * 0.6),
      4,
      30,
    );
    const near = world.playerFeet.clone();
    near.x += Math.sin(angle) * reach;
    near.z += Math.cos(angle) * reach;
    const point = world.nav.randomPointNear(near, 2);
    // The tops of the invisible walls over the water are not places to be.
    if (!point || point.y > 8) continue;
    if (!exposed(point, UPRIGHT * size, world)) continue;

    // The smallest angle between this spot and anyone else's.
    let spread = Math.PI;
    let crowded = false;
    for (const other of taken) {
      const gap = angle - other.angle;
      spread = Math.min(
        spread,
        Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap))),
      );
      if (other.position.distanceTo(point) < 2.5) crowded = true;
    }
    const height = THREE.MathUtils.clamp(point.y - world.playerFeet.y, 0, 6);
    const score =
      (exposed(point, DUCKED * size, world) ? 0 : 3) +
      height * climb +
      spread * 1.5 -
      point.distanceTo(from) * 0.12 -
      (crowded ? 4 : 0);
    if (score > bestScore) {
      best = point;
      bestScore = score;
    }
  }
  return best;
}
