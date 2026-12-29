/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { Effect, Stream } from "effect";

import type { StreamEvent } from "../contract";
import { until } from "../until";
import { FakeDevice } from "./hid/fake-device";
import type { Hid, HidDevice } from "./hid/web-hid";
import { createWebHidSource } from "./webhid";

class FakeHid extends EventTarget implements Hid {
  granted: HidDevice[] = [];
  answer: HidDevice[] = [];

  getDevices() {
    return Promise.resolve(this.granted);
  }

  requestDevice() {
    this.granted.push(...this.answer);
    return Promise.resolve(this.answer);
  }

  tell(type: "connect" | "disconnect", device: HidDevice) {
    this.dispatchEvent(Object.assign(new Event(type), { device }));
  }
}

const listenTo = (hid: Hid | null) => {
  const source = createWebHidSource(() => hid);
  const events: StreamEvent[] = [];
  const stop = Effect.runCallback(
    Stream.runForEach(source.events, (event) =>
      Effect.sync(() => events.push(event))
    )
  );
  const kinds = () =>
    events.map((event) =>
      event.type === "disconnected" ? event.reason : event.type
    );
  return { events, kinds, source, stop };
};

describe("WebHID source", () => {
  test("reads a controller that was already granted, then lets go", async () => {
    const hid = new FakeHid();
    const device = new FakeDevice();
    hid.granted = [device];
    const { kinds, source, stop } = listenTo(hid);
    await until(() => device.opened && device.asked.length === 2);
    // Connected only once there is something to read.
    expect(kinds()).toEqual([]);
    device.report();
    await until(() => kinds().includes("frame"));
    expect(kinds().slice(0, 2)).toEqual(["connected", "frame"]);
    expect(device.asked).toEqual([0x02, 0xa3]);

    await source.rumbler?.()?.start({ strong: 1, weak: 0 }, 100);
    stop();
    await until(() => !device.opened);
    // The motors stop before the device closes.
    expect(device.sent).toEqual([
      [0x05, 1, 0, 0, 0, 255],
      [0x05, 1, 0, 0, 0, 0],
    ]);
    expect(source.rumbler?.()).toBeNull();
  });

  test("survives unplugging and plugging back in", async () => {
    const hid = new FakeHid();
    const device = new FakeDevice();
    hid.granted = [device];
    const { kinds, stop } = listenTo(hid);
    await until(() => device.opened);
    device.report();
    await until(() => kinds().includes("frame"));
    hid.granted = [];
    hid.tell("disconnect", device);
    await until(() => kinds().at(-1) === "unplugged" && !device.opened);
    const before = kinds().length;
    hid.granted = [device];
    hid.tell("connect", device);
    await until(() => device.opened);
    device.report();
    await until(() => kinds().slice(before).includes("frame"));
    expect(kinds()[before]).toBe("connected");
    stop();
  });

  test("a device that does not open is a permission problem", async () => {
    const hid = new FakeHid();
    const device = new FakeDevice();
    device.refuses = true;
    hid.granted = [device];
    const { kinds, stop } = listenTo(hid);
    await until(() => kinds().length > 0);
    expect(kinds()).toEqual(["no-permission"]);
    stop();
  });

  test("asking for access", async () => {
    const hid = new FakeHid();
    const source = createWebHidSource(() => hid);
    expect(await source.request()).toBe("cancelled");
    hid.answer = [new FakeDevice()];
    expect(await source.request()).toBe("granted");
    expect(await createWebHidSource(() => null).request()).toBe("unsupported");
  });

  test("without WebHID it only says there is nothing", async () => {
    const { kinds, stop } = listenTo(null);
    await until(() => kinds().length > 0);
    expect(kinds()).toEqual(["not-found"]);
    stop();
  });
});
