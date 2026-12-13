import * as THREE from "three";

const MIN_X = -24;
const MIN_Z = -46;
const WIDTH = 48;
const DEPTH = 64;

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** One-metre walkability grid over the arena, with A* paths for the bots. */
export class NavGrid {
  private readonly open = new Uint8Array(WIDTH * DEPTH);
  private readonly body = new THREE.Box3();

  constructor(private readonly solids: THREE.Box3[]) {
    for (let cell = 0; cell < this.open.length; cell++) {
      const { x, z } = this.centre(cell);
      this.open[cell] = this.isFree(x, z, 0.4) ? 1 : 0;
    }
  }

  /** True when a body of this radius fits at (x, z) inside the arena. */
  isFree(x: number, z: number, radius = 0.35): boolean {
    if (x < MIN_X + radius || x > MIN_X + WIDTH - radius || z < MIN_Z + radius || z > MIN_Z + DEPTH - radius) {
      return false;
    }
    this.body.min.set(x - radius, 0.1, z - radius);
    this.body.max.set(x + radius, 1.8, z + radius);
    return !this.solids.some((solid) => solid.intersectsBox(this.body));
  }

  /** True when a body can walk the straight line between two points. */
  isClear(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const steps = Math.ceil(from.distanceTo(to) / 0.3);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (!this.isFree(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t)) return false;
    }
    return true;
  }

  randomPointNear(centre: THREE.Vector3, radius: number): THREE.Vector3 | null {
    for (let attempt = 0; attempt < 12; attempt++) {
      const x = centre.x + (Math.random() * 2 - 1) * radius;
      const z = centre.z + (Math.random() * 2 - 1) * radius;
      if (this.isFree(x, z, 0.5)) return new THREE.Vector3(x, 0, z);
    }
    return null;
  }

  /** Waypoints from one point to another; empty when there is no route. */
  path(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
    const start = this.nearestOpen(from);
    const goal = this.nearestOpen(to);
    if (start < 0 || goal < 0) return [];

    const target = this.centre(goal);
    const cost = new Float32Array(this.open.length).fill(Infinity);
    const parent = new Int32Array(this.open.length).fill(-1);
    const done = new Uint8Array(this.open.length);
    const frontier: { cell: number; score: number }[] = [{ cell: start, score: 0 }];
    cost[start] = 0;

    while (frontier.length > 0) {
      let best = 0;
      for (let i = 1; i < frontier.length; i++) if (frontier[i].score < frontier[best].score) best = i;
      const { cell } = frontier[best];
      frontier[best] = frontier[frontier.length - 1];
      frontier.pop();
      if (cell === goal) break;
      if (done[cell]) continue;
      done[cell] = 1;

      const column = cell % WIDTH;
      const row = Math.floor(cell / WIDTH);
      for (const [dx, dz] of STEPS) {
        if (!this.openAt(column + dx, row + dz)) continue;
        // Do not cut across the corner of an obstacle.
        if (dx && dz && (!this.openAt(column + dx, row) || !this.openAt(column, row + dz))) continue;
        const next = cell + dx + dz * WIDTH;
        const total = cost[cell] + (dx && dz ? Math.SQRT2 : 1);
        if (total >= cost[next]) continue;
        cost[next] = total;
        parent[next] = cell;
        const point = this.centre(next);
        frontier.push({ cell: next, score: total + Math.hypot(point.x - target.x, point.z - target.z) });
      }
    }

    if (goal !== start && parent[goal] < 0) return [];
    const route: THREE.Vector3[] = [];
    for (let cell = goal; cell !== start; cell = parent[cell]) route.push(this.centre(cell));
    return route.reverse();
  }

  private openAt(column: number, row: number) {
    return column >= 0 && column < WIDTH && row >= 0 && row < DEPTH && this.open[row * WIDTH + column] === 1;
  }

  private centre(cell: number) {
    return new THREE.Vector3(MIN_X + (cell % WIDTH) + 0.5, 0, MIN_Z + Math.floor(cell / WIDTH) + 0.5);
  }

  private nearestOpen(point: THREE.Vector3): number {
    const column = THREE.MathUtils.clamp(Math.floor(point.x - MIN_X), 0, WIDTH - 1);
    const row = THREE.MathUtils.clamp(Math.floor(point.z - MIN_Z), 0, DEPTH - 1);
    for (let reach = 0; reach <= 3; reach++) {
      for (let dz = -reach; dz <= reach; dz++) {
        for (let dx = -reach; dx <= reach; dx++) {
          if (this.openAt(column + dx, row + dz)) return (row + dz) * WIDTH + column + dx;
        }
      }
    }
    return -1;
  }
}
