/** Caps output at about 60 frames per second. */
export const FRAME_INTERVAL_MS = 1000 / 60;
/** With no change at all, a repeated frame keeps the page's clock alive. */
export const HEARTBEAT_MS = 100;

/**
 * Decides when a frame goes out, on the clock of the events themselves. That way
 * a stall in reading does not merge several taps into one frame: events read in
 * a batch still go out spaced, at the instant they happened.
 */
export class FramePacer {
  private lastSent = Number.NEGATIVE_INFINITY;
  private pendingSince: number | null = null;
  private readonly send: (t: number) => void;

  constructor(send: (t: number) => void) {
    this.send = send;
  }

  /** Before applying an event of instant `t`: whatever is overdue goes first. */
  beforeEvent(t: number) {
    if (this.pendingSince === null) {
      return;
    }
    const due = Math.max(this.lastSent + FRAME_INTERVAL_MS, this.pendingSince);
    if (t > due) {
      this.emit(due);
    }
  }

  /** End of a packet of events that changed the state. */
  changed(t: number) {
    if (t >= this.lastSent + FRAME_INTERVAL_MS) {
      this.emit(t);
    } else {
      this.pendingSince ??= t;
    }
  }

  /** Called by the reading loop with the current clock. */
  tick(now: number) {
    const wait = this.pendingSince === null ? HEARTBEAT_MS : FRAME_INTERVAL_MS;
    if (now >= this.lastSent + wait) {
      this.emit(now);
    }
  }

  /** How long the loop may sleep, in ms, until the next frame is due. */
  timeout(now: number) {
    const wait = this.pendingSince === null ? HEARTBEAT_MS : FRAME_INTERVAL_MS;
    return Math.max(0, Math.min(HEARTBEAT_MS, this.lastSent + wait - now));
  }

  private emit(t: number) {
    // The three evdev nodes have separate queues: the clock never goes back.
    this.lastSent = Math.max(t, this.lastSent);
    this.pendingSince = null;
    this.send(this.lastSent);
  }
}
