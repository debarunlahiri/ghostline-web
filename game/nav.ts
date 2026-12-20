import * as THREE from "three";

export interface Bounds {
  minX: number;
  minZ: number;
  width: number;
  depth: number;
}

export type Move = "walk" | "climb" | "drop" | "leap";

export interface Waypoint {
  /** Feet position to reach. */
  point: THREE.Vector3;
  move: Move;
}

/** Height change that can simply be walked. */
export const STEP = 0.45;
/** Highest ledge a body can pull itself onto. */
export const CLIMB = 2.7;
const DROP = 6.5;
const HEADROOM = 1.75;
const RADIUS = 0.3;
/** Enough to search the whole of the largest map. */
const MAX_EXPANSIONS = 9000;

const CARDINAL = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAGONAL = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * One-metre grid of standing heights over a level, with A* routes that can
 * climb ledges, drop off them and leap gaps.
 */
export class NavGrid {
  /** Floor height per cell; NaN where nothing can stand. */
  private readonly floor: Float32Array;
  private readonly body = new THREE.Box3();

  constructor(
    private readonly solids: THREE.Box3[],
    readonly bounds: Bounds,
  ) {
    this.floor = new Float32Array(bounds.width * bounds.depth);
    for (let cell = 0; cell < this.floor.length; cell++) {
      const { x, z } = this.centre(cell);
      this.floor[cell] = this.standingHeight(x, z);
    }
  }

  /** True when a body fits with its feet at (x, y, z) inside the arena. */
  isFree(x: number, y: number, z: number, radius = RADIUS): boolean {
    const { minX, minZ, width, depth } = this.bounds;
    if (
      x < minX + radius ||
      x > minX + width - radius ||
      z < minZ + radius ||
      z > minZ + depth - radius
    ) {
      return false;
    }
    this.body.min.set(x - radius, y + 0.1, z - radius);
    this.body.max.set(x + radius, y + HEADROOM, z + radius);
    return !this.solids.some((solid) => solid.intersectsBox(this.body));
  }

  /** The surface under a body at (x, z) that is at or just above `from`. */
  groundAt(x: number, z: number, from: number, radius = RADIUS): number {
    let ground = 0;
    for (const { min, max } of this.solids) {
      if (max.y > from + STEP || max.y <= ground) continue;
      if (x + radius * 0.5 < min.x || x - radius * 0.5 > max.x) continue;
      if (z + radius * 0.5 < min.z || z - radius * 0.5 > max.z) continue;
      ground = max.y;
    }
    return ground;
  }

  /** True when a body can walk the straight line without leaving its level. */
  isClear(from: THREE.Vector3, to: THREE.Vector3): boolean {
    if (Math.abs(to.y - from.y) > STEP) return false;
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.3);
    let y = from.y;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      const ground = this.groundAt(x, z, y);
      if (y - ground > STEP || !this.isFree(x, ground, z)) return false;
      y = ground;
    }
    return true;
  }

  randomPointNear(centre: THREE.Vector3, radius: number): THREE.Vector3 | null {
    for (let attempt = 0; attempt < 16; attempt++) {
      const x = centre.x + (Math.random() * 2 - 1) * radius;
      const z = centre.z + (Math.random() * 2 - 1) * radius;
      const cell = this.cellAt(x, z);
      if (cell >= 0 && !Number.isNaN(this.floor[cell]))
        return this.centre(cell);
    }
    return null;
  }

  /**
   * Waypoints from one point to another. When the goal cannot be reached, the
   * route leads to the closest place that can.
   */
  path(from: THREE.Vector3, to: THREE.Vector3, agile: boolean): Waypoint[] {
    const start = this.nearestOpen(from);
    const goal = this.nearestOpen(to);
    if (start < 0 || goal < 0 || start === goal) return [];

    const target = this.centre(goal);
    const size = this.floor.length;
    const cost = new Float32Array(size).fill(Infinity);
    const parent = new Int32Array(size).fill(-1);
    const how: Move[] = new Array(size);
    const done = new Uint8Array(size);
    const frontier = new Heap();
    frontier.push(start, 0);
    cost[start] = 0;

    const { width } = this.bounds;
    let expansions = 0;
    let closest = start;
    let closestGap = Infinity;
    while (frontier.size > 0 && expansions < MAX_EXPANSIONS) {
      const cell = frontier.pop();
      if (cell === goal) break;
      if (done[cell]) continue;
      done[cell] = 1;
      expansions++;

      const column = cell % width;
      const row = Math.floor(cell / width);
      const height = this.floor[cell];
      const gap = this.distanceTo(cell, target);
      if (gap < closestGap) {
        closest = cell;
        closestGap = gap;
      }
      const visit = (next: number, price: number, move: Move) => {
        const total = cost[cell] + price;
        if (total >= cost[next]) return;
        cost[next] = total;
        parent[next] = cell;
        how[next] = move;
        frontier.push(next, total + this.distanceTo(next, target));
      };

      for (const [dx, dz] of CARDINAL) {
        const next = this.index(column + dx, row + dz);
        const rise = next < 0 ? NaN : this.floor[next] - height;
        if (Math.abs(rise) <= STEP) visit(next, 1, "walk");
        else if (agile && rise > 0 && rise <= CLIMB)
          visit(next, 2 + rise, "climb");
        else if (agile && rise < 0 && rise >= -DROP) visit(next, 2, "drop");

        // Leap a gap: the cells between are far below both sides.
        if (!agile || rise > -1) continue;
        for (let span = 2; span <= 3; span++) {
          const far = this.index(column + dx * span, row + dz * span);
          if (far < 0 || Number.isNaN(this.floor[far])) continue;
          if (Math.abs(this.floor[far] - height) > 0.8) continue;
          visit(far, span + 2, "leap");
          break;
        }
      }
      for (const [dx, dz] of DIAGONAL) {
        const next = this.index(column + dx, row + dz);
        const a = this.index(column + dx, row);
        const b = this.index(column, row + dz);
        if (next < 0 || a < 0 || b < 0) continue;
        // Do not cut across the corner of an obstacle.
        if (
          [next, a, b].every(
            (other) => Math.abs(this.floor[other] - height) <= STEP,
          )
        ) {
          visit(next, Math.SQRT2, "walk");
        }
      }
    }

    const end = parent[goal] < 0 ? closest : goal;
    const route: Waypoint[] = [];
    for (let cell = end; cell !== start; cell = parent[cell])
      route.push({ point: this.centre(cell), move: how[cell] });
    return route.reverse();
  }

  private standingHeight(x: number, z: number) {
    const tops = [0];
    for (const { min, max } of this.solids) {
      if (
        max.y <= 0 ||
        x + RADIUS <= min.x ||
        x - RADIUS >= max.x ||
        z + RADIUS <= min.z ||
        z - RADIUS >= max.z
      )
        continue;
      tops.push(max.y);
    }
    tops.sort((a, b) => a - b);
    // The lowest surface with room to stand on it.
    return tops.find((top) => this.isFree(x, top, z, RADIUS)) ?? NaN;
  }

  private index(column: number, row: number) {
    const { width, depth } = this.bounds;
    if (column < 0 || column >= width || row < 0 || row >= depth) return -1;
    const cell = row * width + column;
    return Number.isNaN(this.floor[cell]) ? -1 : cell;
  }

  private cellAt(x: number, z: number) {
    const column = Math.floor(x - this.bounds.minX);
    const row = Math.floor(z - this.bounds.minZ);
    const { width, depth } = this.bounds;
    return column >= 0 && column < width && row >= 0 && row < depth
      ? row * width + column
      : -1;
  }

  /** Flat distance from a cell's centre, without building a vector for it. */
  private distanceTo(cell: number, target: THREE.Vector3) {
    const { minX, minZ, width } = this.bounds;
    return Math.hypot(
      minX + (cell % width) + 0.5 - target.x,
      minZ + Math.floor(cell / width) + 0.5 - target.z,
    );
  }

  private centre(cell: number) {
    const { minX, minZ, width } = this.bounds;
    const y = this.floor[cell];
    return new THREE.Vector3(
      minX + (cell % width) + 0.5,
      Number.isNaN(y) ? 0 : y,
      minZ + Math.floor(cell / width) + 0.5,
    );
  }

  private nearestOpen(point: THREE.Vector3): number {
    const column = Math.floor(point.x - this.bounds.minX);
    const row = Math.floor(point.z - this.bounds.minZ);
    // A cell beside a building takes its roof as the floor, so look for one on
    // the point's own level before settling for another.
    let fallback = -1;
    for (let reach = 0; reach <= 3; reach++) {
      let best = -1;
      let gap = Infinity;
      for (let dz = -reach; dz <= reach; dz++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const cell = this.index(column + dx, row + dz);
          if (cell < 0) continue;
          const rise = Math.abs(this.floor[cell] - point.y);
          const score = rise * 2 + Math.hypot(dx, dz);
          if (score < gap) {
            gap = score;
            best = cell;
          }
        }
      }
      if (best < 0) continue;
      if (Math.abs(this.floor[best] - point.y) <= STEP) return best;
      if (fallback < 0) fallback = best;
    }
    return fallback;
  }
}

/** Minimum-first binary heap of cells. */
class Heap {
  private readonly cells: number[] = [];
  private readonly scores: number[] = [];

  get size() {
    return this.cells.length;
  }

  push(cell: number, score: number) {
    let i = this.cells.length;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.scores[up] <= score) break;
      this.cells[i] = this.cells[up];
      this.scores[i] = this.scores[up];
      i = up;
    }
    this.cells[i] = cell;
    this.scores[i] = score;
  }

  pop() {
    const top = this.cells[0];
    const cell = this.cells.pop()!;
    const score = this.scores.pop()!;
    const length = this.cells.length;
    if (length === 0) return top;
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= length) break;
      if (child + 1 < length && this.scores[child + 1] < this.scores[child])
        child++;
      if (this.scores[child] >= score) break;
      this.cells[i] = this.cells[child];
      this.scores[i] = this.scores[child];
      i = child;
    }
    this.cells[i] = cell;
    this.scores[i] = score;
    return top;
  }
}
