/** Turns a stream of input reports into events. No I/O. */

import { BUTTONS, emptyFrame } from "../../contract";
import type {
  ControllerFrame,
  ControllerInfo,
  StreamEvent,
  Vec2,
} from "../../contract";
import { FramePacer } from "../../frame-pacer";
import { countPresses, round, roundVec } from "../../units";
import {
  NOMINAL_CALIBRATION,
  NO_VERSIONS,
  calibrateMotion,
} from "./feature-report";
import type { Calibration, Versions } from "./feature-report";
import { parseInputReport } from "./input-report";
import type { HidReading } from "./input-report";
import type { HidLink } from "./models";

/** The charge level can flicker between two steps: report it calmly. */
const BATTERY_REFRESH_MS = 5000;

const connectionOf = (link: HidLink): ControllerInfo["connection"] => {
  // The adaptor is on USB, the controller is not. Neither answer is right.
  if (link.dongle) {
    return "unknown";
  }
  return link.bluetooth ? "bluetooth" : "usb";
};

const roundStick = ({ x, y }: Vec2): Vec2 => ({
  x: round(x, 4),
  y: round(y, 4),
});

export class HidReader {
  calibration: Calibration = NOMINAL_CALIBRATION;
  versions: Versions = NO_VERSIONS;

  private readonly link: HidLink;
  private readonly name: string;
  private readonly emit: (event: StreamEvent) => void;
  private readonly pacer = new FramePacer((t) => this.send(t));
  private readonly presses = emptyFrame().presses;
  private reading: HidReading | null = null;
  private motion: ControllerFrame["motion"] | null = null;
  private touches: ControllerFrame["touches"] = [];
  private samples: number[] = [];
  private sentInfo = "";
  private nextBatteryAt = 0;
  private absent = false;
  /** Once the full report came, a stray short one does not undo it. */
  private full = false;

  constructor(link: HidLink, name: string, emit: (event: StreamEvent) => void) {
    this.link = link;
    this.name = name;
    this.emit = emit;
  }

  /** Returns true when a controller has just shown up. */
  receive(reportId: number, data: DataView, t: number): boolean {
    const report = parseInputReport(this.link, reportId, data);
    if (!report) {
      return false;
    }
    if (report === "no-controller") {
      this.leave();
      return false;
    }
    const arrived = this.reading === null;
    this.pacer.beforeEvent(t);
    countPresses(this.presses, this.reading?.buttons ?? null, report.buttons);
    this.motion = report.motion ?? this.motion;
    this.touches = report.touches ?? this.touches;
    const upgraded = report.kind === "full" && !this.full;
    this.full ||= upgraded;
    this.reading = report;
    this.samples.push(t);
    if (arrived || upgraded || t >= this.nextBatteryAt) {
      this.nextBatteryAt = t + BATTERY_REFRESH_MS;
      this.reportInfo();
    }
    this.pacer.changed(t);
    return arrived;
  }

  /** Keeps frames coming when reports stop for a while. */
  tick(now: number) {
    if (this.reading) {
      this.pacer.tick(now);
    }
  }

  /** Call after setting `versions`. Does nothing before the first report. */
  reportInfo() {
    if (!this.reading) {
      return;
    }
    const info: ControllerInfo = {
      battery: this.reading.battery,
      capabilities: {
        analogTriggers: true,
        buttons: [...BUTTONS],
        motion: this.full,
        rumble: true,
        sticks: ["left", "right"],
        touchpad: this.full,
      },
      connection: connectionOf(this.link),
      model: this.link.family,
      name: this.name,
      source: "webhid",
      ...this.versions,
    };
    const text = JSON.stringify(info);
    if (text !== this.sentInfo) {
      this.sentInfo = text;
      this.emit({ info, type: "connected" });
    }
  }

  private leave() {
    if (!this.absent) {
      this.emit({
        reason: this.reading ? "unplugged" : "not-found",
        type: "disconnected",
      });
    }
    this.absent = true;
    this.reading = null;
    this.full = false;
    this.motion = null;
    this.touches = [];
    this.samples = [];
    this.sentInfo = "";
  }

  private send(t: number) {
    if (!this.reading) {
      return;
    }
    this.absent = false;
    const { buttons, sticks, triggers } = this.reading;
    const motion = this.motion
      ? calibrateMotion(this.motion, this.calibration)
      : emptyFrame().motion;
    const { samples } = this;
    this.samples = [];
    this.emit({
      frame: {
        buttons,
        motion: {
          accel: roundVec(motion.accel, 3),
          gyro: roundVec(motion.gyro, 2),
        },
        presses: { ...this.presses },
        samples,
        sticks: {
          left: roundStick(sticks.left),
          right: roundStick(sticks.right),
        },
        t,
        touches: this.touches.map((touch) => ({
          id: touch.id,
          x: round(touch.x, 4),
          y: round(touch.y, 4),
        })),
        triggers: { l2: round(triggers.l2, 4), r2: round(triggers.r2, 4) },
      },
      type: "frame",
    });
  }
}
