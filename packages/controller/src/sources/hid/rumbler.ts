import type { Rumbler, RumbleStrength } from "../source";
import type { HidLink } from "./models";
import { rumbleReport } from "./rumble-report";
import type { HidDevice } from "./web-hid";

/** Moves the motors of an open device, and knows whether they are moving. */
export class HidRumbler implements Rumbler {
  private readonly device: HidDevice;
  private readonly link: HidLink;
  private moving = false;
  private sequence = 0;

  constructor(device: HidDevice, link: HidLink) {
    this.device = device;
    this.link = link;
  }

  start(strength: RumbleStrength): Promise<void> {
    this.moving = true;
    return this.send(strength);
  }

  async stop(): Promise<void> {
    if (this.moving) {
      this.moving = false;
      await this.send({ strong: 0, weak: 0 });
    }
  }

  private send(strength: RumbleStrength) {
    this.sequence += 1;
    const report = rumbleReport(this.link, strength, this.sequence);
    return this.device.sendReport(report.reportId, report.data);
  }
}
