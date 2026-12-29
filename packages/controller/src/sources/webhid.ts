/**
 * DualShock 4 and DualSense through WebHID: everything the controller sends,
 * including the touchpad, motion and battery, in browsers based on Chromium.
 *
 * The visitor grants access once, in a browser dialog. After that the browser
 * remembers it and the controller connects by itself.
 */

import { Data, Deferred, Effect, Queue, Schedule, Stream } from "effect";
import type { Scope } from "effect";

import type { DisconnectReason, StreamEvent } from "../contract";
import { FRAME_INTERVAL_MS } from "../frame-pacer";
import {
  VERSION_REPORTS,
  calibrationReports,
  parseCalibration,
  parseVersions,
  withoutReportId,
} from "./hid/feature-report";
import { BLUETOOTH_REPORTS } from "./hid/input-report";
import { DONGLE_PRODUCT, HID_FILTERS, hidFamily } from "./hid/models";
import type { HidLink } from "./hid/models";
import { HidReader } from "./hid/reader";
import { HidRumbler } from "./hid/rumbler";
import { browserHid } from "./hid/web-hid";
import type {
  Hid,
  HidConnectionEvent,
  HidDevice,
  HidInputReportEvent,
} from "./hid/web-hid";
import type { ControllerSource, Rumbler } from "./source";

/** Another page, or our own previous reading, may take a moment to let go. */
const OPEN_ATTEMPTS = { schedule: Schedule.spaced(200), times: 5 } as const;
const FEATURE_TIMEOUT_MS = 1000;
/** Bluetooth sometimes drops a request, and the next one works. */
const FEATURE_RETRIES = 2;
/** Linux takes a moment to give access to a device that was just plugged in. */
const REOPEN_MS = 3000;

class HidFailure extends Data.TaggedError("HidFailure")<{ cause: unknown }> {}

const attempt = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (cause) => new HidFailure({ cause }),
    try: run,
  });

/** Listens until the scope closes. */
const listen = <E extends Event>(
  target: EventTarget,
  type: string,
  listener: (event: E) => void
): Effect.Effect<void, never, Scope.Scope> => {
  // DOM types cannot tie an event name to its class on a plain target.
  const handler = (event: Event) => listener(event as E);
  return Effect.acquireRelease(
    Effect.sync(() => target.addEventListener(type, handler)),
    () => Effect.sync(() => target.removeEventListener(type, handler))
  );
};

const linkOf = (device: HidDevice): HidLink | null => {
  const family = hidFamily(device.vendorId, device.productId);
  if (!family) {
    return null;
  }
  // Only the Bluetooth descriptor lists the full Bluetooth report as input.
  const bluetooth = device.collections.some((collection) =>
    collection.inputReports?.some(
      (report) => report.reportId === BLUETOOTH_REPORTS[family].id
    )
  );
  return { bluetooth, dongle: device.productId === DONGLE_PRODUCT, family };
};

const readFeature = (device: HidDevice, reportId: number) =>
  attempt(() => device.receiveFeatureReport(reportId)).pipe(
    Effect.timeout(FEATURE_TIMEOUT_MS),
    Effect.retry({ times: FEATURE_RETRIES }),
    Effect.map((data) => withoutReportId(reportId, data)),
    Effect.orElseSucceed(() => null)
  );

/** Asking for the calibration is also what turns on the full Bluetooth report. */
const readFeatures = Effect.fnUntraced(function* readFeatures(
  device: HidDevice,
  link: HidLink,
  reader: HidReader
) {
  for (const reportId of calibrationReports(link)) {
    const data = yield* readFeature(device, reportId);
    if (data) {
      reader.calibration = parseCalibration(data);
      break;
    }
  }
  const versions = yield* readFeature(device, VERSION_REPORTS[link.family]);
  if (versions) {
    reader.versions = parseVersions(link.family, versions);
    reader.reportInfo();
  }
});

/** Opens a device that nobody else is in the middle of opening or closing. */
const openDevice = (device: HidDevice) =>
  Effect.acquireRelease(
    attempt(async () => {
      if (device.opened) {
        await device.close();
      }
      await device.open();
    }).pipe(Effect.retry(OPEN_ATTEMPTS)),
    () => Effect.ignore(attempt(() => device.close()))
  );

interface Session {
  hid: Hid;
  emit: (event: StreamEvent) => void;
  setRumbler: (rumbler: Rumbler | null) => void;
}

/** Reads one device until it goes away, and says why it ended. */
const readDevice = (
  { hid, emit, setRumbler }: Session,
  device: HidDevice,
  link: HidLink
): Effect.Effect<DisconnectReason> =>
  Effect.gen(function* read() {
    const gone = yield* Deferred.make<DisconnectReason>();
    yield* listen<HidConnectionEvent>(hid, "disconnect", (event) => {
      if (event.device === device) {
        Effect.runFork(Deferred.succeed(gone, "unplugged"));
      }
    });
    yield* openDevice(device);

    const reader = new HidReader(link, device.productName, emit);
    const arrivals = yield* Queue.unbounded<null>();
    yield* listen<HidInputReportEvent>(device, "inputreport", (event) => {
      if (reader.receive(event.reportId, event.data, event.timeStamp)) {
        Queue.offerUnsafe(arrivals, null);
      }
    });
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        setInterval(() => reader.tick(performance.now()), FRAME_INTERVAL_MS)
      ),
      (timer) => Effect.sync(() => clearInterval(timer))
    );
    const rumbler = new HidRumbler(device, link);
    // Released before the device closes, so the motors never stay on.
    yield* Effect.acquireRelease(
      Effect.sync(() => setRumbler(rumbler)),
      () =>
        Effect.sync(() => setRumbler(null)).pipe(
          Effect.andThen(Effect.ignore(attempt(() => rumbler.stop())))
        )
    );

    const features = readFeatures(device, link, reader);
    yield* features.pipe(
      // Behind the wireless adaptor another controller can show up later, with
      // its own calibration.
      Effect.andThen(
        link.dongle
          ? Effect.forever(Queue.take(arrivals).pipe(Effect.andThen(features)))
          : Effect.void
      ),
      Effect.forkScoped
    );
    return yield* Deferred.await(gone);
  }).pipe(
    Effect.scoped,
    Effect.orElseSucceed((): DisconnectReason => "no-permission")
  );

export type HidRequestResult =
  | "granted"
  /** The visitor closed the browser's dialog without choosing. */
  | "cancelled"
  /** This browser has no WebHID. */
  | "unsupported"
  /** Blocked, or not called from a click. */
  | "failed";

export interface WebHidSource extends ControllerSource {
  id: "webhid";
  isSupported: () => boolean;
  /**
   * Opens the browser's dialog. Call it straight from a click. The chosen
   * controller is the one read from the next time `events` runs.
   */
  request: () => Promise<HidRequestResult>;
}

export const createWebHidSource = (
  getHid: () => Hid | null = browserHid
): WebHidSource => {
  let preferred: HidDevice | null = null;
  let rumbler: Rumbler | null = null;

  const grantedDevice = Effect.fnUntraced(function* find(
    hid: Hid,
    lost: HidDevice | null
  ) {
    const devices = yield* attempt(() => hid.getDevices()).pipe(
      Effect.orElseSucceed((): HidDevice[] => [])
    );
    const known = devices.filter(
      (device) => device !== lost && linkOf(device) !== null
    );
    return known.find((device) => device === preferred) ?? known[0] ?? null;
  });

  const events = Stream.callback<StreamEvent>(
    Effect.fnUntraced(function* run(queue) {
      const emit = (event: StreamEvent) => {
        Queue.offerUnsafe(queue, event);
      };
      const hid = getHid();
      if (!hid) {
        emit({ reason: "not-found", type: "disconnected" });
        return;
      }
      const plugged = yield* Queue.sliding<null>(1);
      yield* listen(hid, "connect", () => {
        Queue.offerUnsafe(plugged, null);
      });
      const session: Session = {
        emit,
        hid,
        setRumbler: (next) => {
          rumbler = next;
        },
      };

      let reason: DisconnectReason = "not-found";
      let lost: HidDevice | null = null;
      while (true) {
        const device: HidDevice | null = yield* grantedDevice(hid, lost);
        const link = device && linkOf(device);
        if (device && link) {
          reason = yield* readDevice(session, device, link);
        } else if (reason === "no-permission") {
          reason = "not-found";
        }
        emit({ reason, type: "disconnected" });
        if (device && reason === "unplugged") {
          // Another granted controller may still be there.
          lost = device;
          continue;
        }
        lost = null;
        const wait = Queue.take(plugged);
        yield* reason === "no-permission"
          ? wait.pipe(Effect.timeoutOption(REOPEN_MS))
          : wait;
      }
    })
  );

  return {
    events,
    id: "webhid",
    isSupported: () => getHid() !== null,
    request: async () => {
      const hid = getHid();
      if (!hid) {
        return "unsupported";
      }
      try {
        const chosen = await hid.requestDevice({ filters: HID_FILTERS });
        const device = chosen.find((candidate) => linkOf(candidate) !== null);
        if (!device) {
          return "cancelled";
        }
        preferred = device;
        return "granted";
      } catch {
        return "failed";
      }
    },
    rumbler: () => rumbler,
  };
};
