/** A DualShock 4 on USB, for tests. */

import type { HidDevice } from "./web-hid";

export class FakeDevice extends EventTarget implements HidDevice {
  opened = false;
  refuses = false;
  readonly vendorId = 0x05_4c;
  readonly productId = 0x09_cc;
  readonly productName = "Wireless Controller";
  readonly collections = [{ inputReports: [{ reportId: 1 }] }];
  readonly asked: number[] = [];
  readonly sent: number[][] = [];

  open() {
    if (this.refuses || this.opened) {
      return Promise.reject(new Error("refused"));
    }
    this.opened = true;
    return Promise.resolve();
  }

  close() {
    this.opened = false;
    return Promise.resolve();
  }

  sendReport(reportId: number, data: BufferSource) {
    const bytes = ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer)
      : new Uint8Array(data);
    this.sent.push([reportId, ...bytes.subarray(0, 5)]);
    return Promise.resolve();
  }

  receiveFeatureReport(reportId: number) {
    this.asked.push(reportId);
    return Promise.resolve(new DataView(new ArrayBuffer(64)));
  }

  report() {
    const data = new DataView(new ArrayBuffer(63));
    // Directional pad released, on battery.
    data.setUint8(4, 8);
    data.setUint8(29, 5);
    this.dispatchEvent(
      Object.assign(new Event("inputreport"), {
        data,
        device: this,
        reportId: 1,
      })
    );
  }
}
