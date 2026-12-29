/// <reference types="bun" />
/**
 * Leitor evdev em uma thread só dele.
 *
 * Um read() bloqueante por nó no fs assíncrono prenderia uma thread do pool do
 * runtime por nó. Aqui os descritores são O_NONBLOCK e um único poll(2) espera
 * pelos três juntos, nesta thread: o pool nunca é usado, e uma travada no
 * servidor do Vite não atrasa a leitura.
 *
 * SÓ LEITURA: os nós abrem com O_RDONLY, o que já impede LED e vibração pelo
 * evdev. O único pedido com efeito é o EVIOCGRAB, e só no touchpad.
 *
 * Fala com hub.ts: envia StreamEvent e recebe "stop". O arquivo é carregado
 * direto pelo Bun, fora do Vite, por isso os imports são relativos.
 */

import { dlopen, ptr } from "bun:ffi";
import { closeSync, constants, openSync, readSync } from "node:fs";

import type { ControllerInfo, StreamEvent } from "../contract";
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
import { FramePacer } from "./frame-pacer";

declare const self: Worker;

const RESCAN_MS = 1000;
const INFO_REFRESH_MS = 30_000;
/** Os três nós não surgem juntos: espera um pouco antes de seguir sem um deles. */
const SCANS_BEFORE_PARTIAL = 3;
/** O udev leva um instante para dar acesso ao grupo `input` em um nó novo. */
const SCANS_BEFORE_NO_PERMISSION = 2;
/** Maior que o buffer do kernel por cliente: um read nunca corta um pacote. */
const READ_EVENTS = 512;

const CLOCK_MONOTONIC = 1;
const POLLIN = 0x0_01;
const POLL_GONE = 0x0_08 | 0x0_10 | 0x0_20; // POLLERR | POLLHUP | POLLNVAL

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

/** O process.hrtime do Bun conta desde o início do processo, não serve aqui. */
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

const emit = (event: StreamEvent) => self.postMessage(event);

const state = new ControllerState();
const readBuffer = Buffer.alloc(READ_EVENTS * EVENT_BYTES);

let stopped = false;
let nodes: OpenNode[] = [];
let source: ControllerNodes | null = null;
let pacer = new FramePacer(() => {});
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
 * O evdev só conta mudanças. Na abertura, e depois de perder eventos, o estado
 * vem inteiro por ioctl.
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
    // struct input_mt_request_layout: código seguido de um valor por slot.
    const request = new Int32Array([code, 0, 0]);
    const size = BigInt(EVIOCGMTSLOTS(request.byteLength));
    return libc.ioctl(fd, size, ptr(request)) < 0 ? null : request.slice(1);
  });
  if (ids && xs && ys) {
    ids.forEach((trackingId, index) =>
      state.setSlot(index, { trackingId, x: xs[index], y: ys[index] })
    );
  }
  const slot = readAxis(fd, ABS_MT_SLOT);
  if (slot) {
    state.touchAxis(ABS_MT_SLOT, slot.value);
  }
};

const closeNodes = () => {
  for (const { fd } of nodes) {
    try {
      closeSync(fd); // fechar também devolve o touchpad ao desktop
    } catch {
      // o nó já não existe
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
  // Falha se outro processo já segura o nó: tenta de novo até ele soltar.
  touchpadGrabbed = libc.ioctl(touchpad.fd, BigInt(EVIOCGRAB), 1) === 0;
  nextGrabAt = t + RESCAN_MS;
};

/** Devolve true quando há um controle aberto. */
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

  pacer = new FramePacer((t) =>
    emit({ type: "frame", frame: state.snapshot(t) })
  );
  pacer.changed(now());
  return true;
};

const drain = (node: OpenNode) => {
  const length = readSync(node.fd, readBuffer, 0, readBuffer.length, null);
  let dropped = false;
  for (const event of parseEvents(readBuffer, length)) {
    if (event.type === EV_SYN && event.code === SYN_DROPPED) {
      dropped = true;
    }
    // Depois de uma perda, o lote inteiro é velho: o ioctl abaixo o substitui.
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
      pacer.changed(event.t);
    }
  }
  if (dropped) {
    syncNode(node, true);
    pacer.changed(now());
  }
};

/** Uma volta do laço. Devolve false quando o controle sumiu. */
const pump = (): boolean => {
  // struct pollfd: int fd; short events; short revents.
  nodes.forEach((node, index) => {
    pollFds[index * 2] = node.fd;
    pollFds[index * 2 + 1] = POLLIN;
  });
  const timeout = Math.ceil(pacer.timeout(now()));
  const ready = libc.poll(ptr(pollFds), BigInt(nodes.length), timeout);

  if (ready > 0) {
    for (const [index, node] of nodes.entries()) {
      const revents = pollFds[index * 2 + 1] >> 16;
      if (revents & POLL_GONE) {
        return false;
      }
      if (revents & POLLIN) {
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
    // ENODEV ao desconectar no meio de uma leitura.
    open = false;
  }
  if (open) {
    // Volta ao event loop a cada giro para receber o "stop".
    setImmediate(loop);
    return;
  }
  if (nodes.length > 0) {
    closeNodes();
    reportDisconnected("unplugged");
  }
  setTimeout(loop, RESCAN_MS);
};

self.onmessage = (message: MessageEvent) => {
  if (message.data !== "stop") {
    return;
  }
  stopped = true;
  closeNodes();
  process.exit(0); // encerra só esta thread
};

loop();
