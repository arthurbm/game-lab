import { FULL_DUALSHOCK4, emptyFrame } from "../contract";
import type { ButtonId, ControllerFrame, StreamEvent } from "../contract";
import { FRAME_INTERVAL_MS } from "./frame-pacer";

export type SimulatorMode = "1" | "ps-morto";

/**
 * O ciclo permite completar o teste guiado inteiro sem hardware. A parte quieta
 * cabe na medição de repouso (3 s) e é menor que o prazo de um pedido (5 s). A
 * parte ativa cabe no limite do repouso (10 s), então ele sempre acha uma pausa.
 */
const QUIET_MS = 3300;
const TAPS_PER_BURST = 8;
/** Uma rodada em que todo botão desce uma vez. Sobram 190 ms com tudo solto, mais
 *  que os 150 ms que o teste espera antes de pedir de novo. */
const TAP_MS = 750;
const BURST_MS = TAPS_PER_BURST * TAP_MS;
const CYCLE_MS = QUIET_MS + BURST_MS;

const SLOT_MS = 200;
const PRESS_MS = 160;
const SLOTS: ButtonId[][] = [
  ["cross", "dpadUp", "l1", "share", "ps", "l3"],
  ["circle", "square", "dpadLeft", "dpadRight", "l2", "r2"],
  ["triangle", "dpadDown", "r1", "options", "r3", "touchpad"],
];
const LAPS_PER_BURST = 8;
/** Vezes que os dedos percorrem o touchpad por rajada. */
const SWIPES_PER_BURST = 4;
/** Cada dedo cobre metade do touchpad, em três linhas. */
const ROWS_PER_FINGER = 3;

/** Vaivém de 0 a 1 a 0. */
const wave = (phase: number) => 1 - Math.abs(2 * phase - 1);

/** Quadro simulado em um instante. Puro, para poder ser testado. */
export const simulatedFrame = (
  elapsed: number,
  mode: SimulatorMode
): ControllerFrame => {
  const frame = emptyFrame();
  const cycle = Math.floor(elapsed / CYCLE_MS);
  const burst = (elapsed % CYCLE_MS) - QUIET_MS;

  SLOTS.forEach((buttons, index) => {
    const sinceSlot = burst - index * SLOT_MS;
    const at = sinceSlot % TAP_MS;
    const down = sinceSlot >= 0 && at < PRESS_MS;
    const taps = sinceSlot >= 0 ? Math.floor(sinceSlot / TAP_MS) + 1 : 0;
    const pressed = cycle * TAPS_PER_BURST + taps;
    for (const button of buttons) {
      if (button === "ps" && mode === "ps-morto") {
        continue;
      }
      frame.buttons[button] = down;
      frame.presses[button] = pressed;
    }
    if (down && buttons.includes("l2")) {
      // Trapézio: passa parte do tempo no fundo do curso.
      const value = Math.min(1, wave(at / PRESS_MS) * 1.5);
      frame.triggers.l2 = value;
      frame.triggers.r2 = value;
    }
  });

  // Tremor de um degrau do conversor de 8 bits, como no controle real.
  const jitter = (seed: number) =>
    Math.sin(elapsed / 37 + seed) > 0.6 ? 1 / 128 : 0;
  frame.sticks.left = { x: jitter(0), y: jitter(2) };
  frame.sticks.right = { x: -jitter(4), y: jitter(5) };

  if (burst >= 0) {
    const progress = burst / BURST_MS;
    const angle = progress * LAPS_PER_BURST * 2 * Math.PI;
    // Sai do centro e volta a ele em 5% do tempo.
    const radius = Math.min(1, progress * 20, (1 - progress) * 20);
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    frame.sticks.left = { x, y };
    frame.sticks.right = { x: -x, y };

    const swipe = Math.floor(progress * SWIPES_PER_BURST);
    const path = ((progress * SWIPES_PER_BURST) % 1) * ROWS_PER_FINGER;
    const row = Math.min(Math.floor(path), ROWS_PER_FINGER - 1);
    const along = path - row;
    const touchX = row % 2 === 0 ? along : 1 - along;
    const touchY = (row + 0.5) / (ROWS_PER_FINGER * 2);
    const touchId = (cycle * SWIPES_PER_BURST + swipe) * 2;
    frame.touches = [
      { id: touchId, x: touchX, y: touchY },
      { id: touchId + 1, x: 1 - touchX, y: touchY + 0.5 },
    ];
  }

  // Balanço lento. O giroscópio é a derivada dos ângulos.
  const pitch = 0.35 * Math.sin(elapsed / 1400);
  const roll = 0.5 * Math.sin(elapsed / 1900);
  const degreesPerSecond = (180 / Math.PI) * 1000;
  frame.motion = {
    accel: {
      x: Math.sin(roll) * Math.cos(pitch),
      y: Math.cos(roll) * Math.cos(pitch),
      z: Math.sin(pitch),
    },
    gyro: {
      x: (0.35 / 1400) * Math.cos(elapsed / 1400) * degreesPerSecond,
      y: 0,
      z: (0.5 / 1900) * Math.cos(elapsed / 1900) * degreesPerSecond,
    },
  };
  return frame;
};

export const startSimulator = (
  mode: SimulatorMode,
  emit: (event: StreamEvent) => void
): (() => void) => {
  emit({
    type: "connected",
    info: {
      model: "dualshock4",
      source: "simulator",
      capabilities: FULL_DUALSHOCK4,
      name: "DualShock 4",
      hardwareVersion: "0xb408",
      firmwareVersion: "0xa007",
      connection: "usb",
      battery: { level: 0.75, charging: true },
    },
  });
  const start = performance.now();
  const timer = setInterval(() => {
    const t = performance.now();
    emit({ type: "frame", frame: { ...simulatedFrame(t - start, mode), t } });
  }, FRAME_INTERVAL_MS);
  return () => clearInterval(timer);
};
