/// <reference types="bun" />
/**
 * The evdev reader, in a thread of its own.
 *
 * One blocking read() per node through the async fs would hold a thread of the
 * runtime's pool per node. Here the descriptors are O_NONBLOCK and a single
 * poll(2) waits for all three, in this thread: the pool is never used, and a
 * stall in the Vite server does not delay the reading.
 *
 * READ ONLY: the nodes open with O_RDONLY, which already rules out light and
 * vibration through evdev. The only request with an effect is EVIOCGRAB, and
 * only on the touchpad.
 *
 * Talks to evdev-source.ts: sends StreamEvent and receives "stop". Bun loads
 * this file directly, outside Vite, which is why the imports are relative.
 */

import { dlopen, ptr } from "bun:ffi";
import { closeSync, constants, openSync, readSync } from "node:fs";

import { bitField, hasAny } from "../bits";
import type { ControllerInfo, StreamEvent } from "../contract";
import { FramePacer } from "../frame-pacer";
import { findController, readInfo } from "./devices";
import type { ControllerNodes } from "./devices";
import {
  ABS_MT_POSITION_X,
  ABS_MT_POSITION_Y,
  ABS_MT_SLOT,
  ABS_MT_TRACKING_ID,
  BTN_LEFT,
  ControllerState,
  EVENT_BYTES,
  EVIOCGABS,
  EVIOCGKEY,
  EVIOCGMTSLOTS,
  EVIOCGRAB,
  EVIOCSCLOCKID,
  EV_ABS,
  EV_KEY,
  EV_SYN,
  KEY_BYTES,
  MAIN_AXES,
  MAIN_KEYS,
  MOTION_AXES,
  SYN_DROPPED,
  SYN_REPORT,
  isKeyDown,
  parseEvents,
} from "./evdev-protocol";

declare const self: Worker;

const RESCAN_MS = 1000;
const INFO_REFRESH_MS = 30_000;
/** The three nodes do not appear together: wait a little before going without one. */
const SCANS_BEFORE_PARTIAL = 3;
/** udev takes a moment to give the `input` group access to a new node. */
const SCANS_BEFORE_NO_PERMISSION = 2;
/** Larger than the kernel's buffer per client: a read never splits a packet. */
const READ_EVENTS = 512;

const CLOCK_MONOTONIC = 1;
const POLLIN = 0x0_01;
/** POLLERR (0x08), POLLHUP (0x10) and POLLNVAL (0x20) together. */
const POLL_GONE = 0x0_38;

const libc = dlopen("libc.so.6", {
  ioctl: { args: ["i32", "u64", "ptr"], returns: "i32" },
  poll: { args: ["ptr", "u64", "i32"], returns: "i32" },
  clock_gettime: { args: ["i32", "ptr"], returns: "i32" },
}).symbols;

type Role = "main" | "motion" | "touchpad";
interface OpenNode {
  role: Role;
  fd: number;
}

/** Bun's process.hrtime counts from the start of the process: no use here. */
const timespec = new BigInt64Array(2);
const now = (): number => {
  libc.clock_gettime(CLOCK_MONOTONIC, ptr(timespec));
  return Number(timespec[0]) * 1000 + Number(timespec[1]) / 1e6;
};

const absinfo = new Int32Array(6);
const readAxis = (fd: number, axis: number) => {
  if (libc.ioctl(fd, BigInt(EVIOCGABS(axis)), ptr(absinfo)) < 0) {
    return null;
  }
  return {
    value: absinfo[0],
    maximum: absinfo[2],
    resolution: absinfo[5],
  };
};

// oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker's postMessage has no target origin, only a window's does.
const emit = (event: StreamEvent) => self.postMessage(event);

const state = new ControllerState();
const readBuffer = Buffer.alloc(READ_EVENTS * EVENT_BYTES);

let stopped = false;
let nodes: OpenNode[] = [];
let source: ControllerNodes | null = null;
/** When each reading since the last frame arrived. */
let arrivals: number[] = [];
const sendFrame = (t: number) => {
  const samples = arrivals;
  arrivals = [];
  emit({ frame: state.snapshot(t, samples), type: "frame" });
};
let pacer = new FramePacer(sendFrame);
let pollFds = new Int32Array(0);
let touchpadGrabbed = false;
let nextGrabAt = 0;
let nextInfoAt = 0;
let lastInfo = "";
let lastDisconnect: string | null = null;
let everConnected = false;
let partialScans = 0;
let deniedScans = 0;

const reportInfo = (info: ControllerInfo) => {
  const text = JSON.stringify(info);
  if (text === lastInfo) {
    return;
  }
  lastInfo = text;
  emit({ type: "connected", info });
};

const reportDisconnected = (
  reason: Extract<StreamEvent, { type: "disconnected" }>["reason"]
) => {
  if (lastDisconnect === reason) {
    return;
  }
  lastDisconnect = reason;
  lastInfo = "";
  emit({ type: "disconnected", reason });
};

/**
 * evdev only tells changes. On opening, and after losing events, the whole state
 * comes through ioctl.
 */
const syncNode = ({ role, fd }: OpenNode, count: boolean) => {
  const keys = new Uint8Array(KEY_BYTES);
  const gotKeys = libc.ioctl(fd, BigInt(EVIOCGKEY), ptr(keys)) >= 0;

  if (role === "main") {
    if (gotKeys) {
      for (const code of MAIN_KEYS.keys()) {
        state.mainKey(code, isKeyDown(keys, code), count);
      }
    }
    for (const axis of MAIN_AXES) {
      const info = readAxis(fd, axis);
      if (info) {
        state.mainAxis(axis, info.value, count);
      }
    }
    return;
  }

  if (role === "motion") {
    for (const axis of MOTION_AXES) {
      const info = readAxis(fd, axis);
      if (!info) {
        continue;
      }
      state.setMotionResolution(axis, info.resolution);
      state.motionAxis(axis, info.value);
    }
    return;
  }

  if (gotKeys) {
    state.setButton("touchpad", isKeyDown(keys, BTN_LEFT), count);
  }
  const width = readAxis(fd, ABS_MT_POSITION_X)?.maximum;
  const height = readAxis(fd, ABS_MT_POSITION_Y)?.maximum;
  if (width && height) {
    state.setTouchSize(width, height);
  }
  const [ids, xs, ys] = [
    ABS_MT_TRACKING_ID,
    ABS_MT_POSITION_X,
    ABS_MT_POSITION_Y,
  ].map((code) => {
    // struct input_mt_request_layout: a code, then one value per slot.
    const request = new Int32Array([code, 0, 0]);
    const size = BigInt(EVIOCGMTSLOTS(request.byteLength));
    return libc.ioctl(fd, size, ptr(request)) < 0 ? null : request.slice(1);
  });
  if (ids && xs && ys) {
    for (const [index, trackingId] of ids.entries()) {
      state.setSlot(index, { trackingId, x: xs[index], y: ys[index] });
    }
  }
  const slot = readAxis(fd, ABS_MT_SLOT);
  if (slot) {
    state.touchAxis(ABS_MT_SLOT, slot.value);
  }
};

const closeNodes = () => {
  for (const { fd } of nodes) {
    try {
      // Closing also gives the touchpad back to the desktop.
      closeSync(fd);
    } catch {
      // The node no longer exists.
    }
  }
  nodes = [];
  source = null;
  touchpadGrabbed = false;
};

const grabTouchpad = (t: number) => {
  const touchpad = nodes.find((node) => node.role === "touchpad");
  if (touchpadGrabbed || !touchpad || t < nextGrabAt) {
    return;
  }
  // Fails while another process holds the node: try again until it lets go.
  touchpadGrabbed = libc.ioctl(touchpad.fd, BigInt(EVIOCGRAB), 1) === 0;
  nextGrabAt = t + RESCAN_MS;
};

/** Returns true when a controller is open. */
const tryOpen = (): boolean => {
  const found = findController();
  if (!found) {
    partialScans = 0;
    deniedScans = 0;
    reportDisconnected(everConnected ? "unplugged" : "not-found");
    return false;
  }
  if (!found.motion || !found.touchpad) {
    partialScans += 1;
    if (partialScans < SCANS_BEFORE_PARTIAL) {
      return false;
    }
  }

  const wanted: [Role, string | null][] = [
    ["main", found.main],
    ["motion", found.motion],
    ["touchpad", found.touchpad],
  ];
  try {
    for (const [role, path] of wanted) {
      if (!path) {
        continue;
      }
      // oxlint-disable-next-line no-bitwise -- open(2) takes its flags as bits.
      const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
      nodes.push({ role, fd });
      libc.ioctl(
        fd,
        BigInt(EVIOCSCLOCKID),
        ptr(new Int32Array([CLOCK_MONOTONIC]))
      );
    }
  } catch (error) {
    closeNodes();
    const { code } = error as NodeJS.ErrnoException;
    if (code === "EACCES" || code === "EPERM") {
      deniedScans += 1;
      if (deniedScans >= SCANS_BEFORE_NO_PERMISSION) {
        reportDisconnected("no-permission");
      }
    }
    return false;
  }

  partialScans = 0;
  deniedScans = 0;
  source = found;
  pollFds = new Int32Array(nodes.length * 2);
  state.release();
  for (const node of nodes) {
    syncNode(node, false);
  }

  everConnected = true;
  lastDisconnect = null;
  reportInfo(readInfo(found));
  nextInfoAt = now() + INFO_REFRESH_MS;
  nextGrabAt = 0;
  grabTouchpad(now());

  arrivals = [];
  pacer = new FramePacer(sendFrame);
  pacer.changed(now());
  return true;
};

const drain = (node: OpenNode) => {
  const timekeeper: Role = source?.motion ? "motion" : "main";
  const length = readSync(node.fd, readBuffer, 0, readBuffer.length, null);
  let dropped = false;
  for (const event of parseEvents(readBuffer, length)) {
    if (event.type === EV_SYN && event.code === SYN_DROPPED) {
      dropped = true;
    }
    // After a loss the whole batch is stale: the ioctl below replaces it.
    if (dropped) {
      continue;
    }

    pacer.beforeEvent(event.t);
    if (event.type === EV_KEY) {
      if (node.role === "main") {
        state.mainKey(event.code, event.value !== 0);
      } else if (node.role === "touchpad" && event.code === BTN_LEFT) {
        state.setButton("touchpad", event.value !== 0);
      }
    } else if (event.type === EV_ABS) {
      if (node.role === "main") {
        state.mainAxis(event.code, event.value);
      } else if (node.role === "motion") {
        state.motionAxis(event.code, event.value);
      } else {
        state.touchAxis(event.code, event.value);
      }
    } else if (event.type === EV_SYN && event.code === SYN_REPORT) {
      // One report from the controller reaches all three nodes. Motion changes in
      // every one of them, so that node alone tells when each arrived.
      if (node.role === timekeeper) {
        arrivals.push(event.t);
      }
      pacer.changed(event.t);
    }
  }
  if (dropped) {
    syncNode(node, true);
    pacer.changed(now());
  }
};

/** One turn of the loop. Returns false when the controller is gone. */
const pump = (): boolean => {
  // struct pollfd: int fd; short events; short revents.
  for (const [index, node] of nodes.entries()) {
    pollFds[index * 2] = node.fd;
    pollFds[index * 2 + 1] = POLLIN;
  }
  const timeout = Math.ceil(pacer.timeout(now()));
  const ready = libc.poll(ptr(pollFds), BigInt(nodes.length), timeout);

  if (ready > 0) {
    for (const [index, node] of nodes.entries()) {
      const revents = bitField(pollFds[index * 2 + 1], 16, 16);
      if (hasAny(revents, POLL_GONE)) {
        return false;
      }
      if (hasAny(revents, POLLIN)) {
        drain(node);
      }
    }
  }

  const t = now();
  pacer.tick(t);
  grabTouchpad(t);
  if (source && t >= nextInfoAt) {
    nextInfoAt = t + INFO_REFRESH_MS;
    reportInfo(readInfo(source));
  }
  return true;
};

const loop = () => {
  if (stopped) {
    return;
  }
  let open = nodes.length > 0;
  try {
    open = open ? pump() : tryOpen();
  } catch {
    // ENODEV when unplugged in the middle of a read.
    open = false;
  }
  if (open) {
    // Back to the event loop on every turn, to receive the "stop".
    setImmediate(loop);
    return;
  }
  if (nodes.length > 0) {
    closeNodes();
    reportDisconnected("unplugged");
  }
  setTimeout(loop, RESCAN_MS);
};

self.addEventListener("message", (message: MessageEvent) => {
  if (message.data !== "stop") {
    return;
  }
  stopped = true;
  closeNodes();
  // Ends only this thread.
  process.exit(0);
});

loop();
