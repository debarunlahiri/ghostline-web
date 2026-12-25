/** How close the player has to be to set off a slam, and how far it reaches. */
const SLAM_RANGE = 5.5;
export const SLAM_REACH = 6.5;
/** The warning before it lands, the time to get out of the way. */
const SLAM_WINDUP = 1;
const SLAM_EVERY = 7;
/** Metres walked between footfalls heavy enough to feel. */
const STRIDE = 1.5;

export interface BossEvent {
  /** It has started raising its fists. */
  warn?: boolean;
  /** The blow has landed. */
  slam?: boolean;
  /** It has just lost half of what it had. */
  enraged?: boolean;
  /** A heavy footfall. */
  step?: boolean;
}

/** What only the juggernaut does: stomps, slams and losing its temper. */
export class Boss {
  enraged = false;
  private windup = 0;
  private cooldown = 3;
  private walked = 0;

  /** Rooted to the spot while the blow is coming. */
  get slamming() {
    return this.windup > 0;
  }

  update(
    dt: number,
    left: number,
    walked: number,
    gap: number,
    fighting: boolean,
  ): BossEvent {
    const event: BossEvent = {};
    this.walked += walked;
    if (this.walked > STRIDE) {
      this.walked = 0;
      event.step = true;
    }
    if (!this.enraged && left <= 0.5) {
      this.enraged = true;
      event.enraged = true;
    }
    this.cooldown -= dt;
    if (this.windup > 0) {
      this.windup -= dt;
      if (this.windup <= 0) {
        this.windup = 0;
        this.cooldown = this.enraged ? SLAM_EVERY * 0.6 : SLAM_EVERY;
        event.slam = true;
      }
    } else if (fighting && this.cooldown <= 0 && gap < SLAM_RANGE) {
      this.windup = SLAM_WINDUP;
      event.warn = true;
    }
    return event;
  }
}
