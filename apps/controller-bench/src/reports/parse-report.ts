import { BUTTONS, FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type { ControllerInfo } from "@lab/controller/contract";

import { VERDICT_LABELS } from "@/diagnosis/contract";
import type { Report, Results, Verdict } from "@/diagnosis/contract";

/** O formato de Laudo.id. Sem ponto nem barra, não há como sair da pasta. */
const REPORT_ID = /^\d{4}-\d{2}-\d{2}-\d{6}$/;
/** Endereço Bluetooth, com ou sem separador, com ":" ou "-". */
const DEVICE_ADDRESS = /\b[0-9a-f]{2}(?:[:-]?[0-9a-f]{2}){5}\b/gi;

const MAX_TEXT = 2000;
const MAX_ITEMS = 100;

const SEVERITIES = ["ok", "attention", "fault"] as const;

type Fields = Record<string, unknown>;

const fail: (path: string) => never = (path: string): never => {
  throw new Error(`Laudo inválido: ${path}`);
};

const object = (value: unknown, path: string): Fields => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(path);
  }
  return value as Fields;
};

const number = (value: unknown, path: string): number => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(path);
  }
  return value;
};

const boolean = (value: unknown, path: string): boolean => {
  if (typeof value !== "boolean") {
    fail(path);
  }
  return value;
};

/** O repositório é público: nenhum texto leva o endereço do controle ao disco. */
const text = (value: unknown, path: string): string => {
  if (typeof value !== "string" || value.length > MAX_TEXT) {
    fail(path);
  }
  return value.replace(DEVICE_ADDRESS, "[removido]");
};

const array = <T>(
  value: unknown,
  path: string,
  item: (value: unknown, path: string) => T
): T[] => {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) {
    fail(path);
  }
  return value.map((entry, index) => item(entry, `${path}[${index}]`));
};

const oneOf = <T extends string>(
  value: unknown,
  options: readonly T[],
  path: string
): T => options.find((option) => option === value) ?? fail(path);

const verdict = (value: unknown, path: string) =>
  oneOf(value, Object.keys(VERDICT_LABELS) as Verdict[], path);

const numbers = <TKey extends string>(
  value: unknown,
  keys: readonly TKey[],
  path: string
): Record<TKey, number> => {
  const fields = object(value, path);
  return Object.fromEntries(
    keys.map((key) => [key, number(fields[key], `${path}.${key}`)])
  ) as Record<TKey, number>;
};

const parseResults = (value: unknown): Results => {
  const results = object(value, "results");
  const buttons = object(results.buttons, "results.buttons");
  const triggers = object(results.triggers, "results.triggers");
  const sticks = object(results.sticks, "results.sticks");
  const touchpad = object(results.touchpad, "results.touchpad");

  const button = (id: string) => {
    const path = `results.buttons.${id}`;
    const fields = object(buttons[id], path);
    return {
      verdict: verdict(fields.verdict, path),
      ...numbers(fields, ["asked", "answered", "bounces"], path),
      stuck: boolean(fields.stuck, path),
    };
  };
  const trigger = (id: string) => {
    const path = `results.triggers.${id}`;
    const fields = object(triggers[id], path);
    return {
      verdict: verdict(fields.verdict, path),
      ...numbers(fields, ["rest", "max"], path),
    };
  };
  const stick = (id: string) => {
    const path = `results.sticks.${id}`;
    const fields = object(sticks[id], path);
    return {
      verdict: verdict(fields.verdict, path),
      rest: numbers(fields.rest, ["x", "y", "noise"], path),
      range: numbers(fields.range, ["minX", "maxX", "minY", "maxY"], path),
    };
  };

  return {
    buttons: Object.fromEntries(
      BUTTONS.map((id) => [id, button(id)])
    ) as Results["buttons"],
    triggers: { l2: trigger("l2"), r2: trigger("r2") },
    sticks: { left: stick("left"), right: stick("right") },
    touchpad: {
      verdict: verdict(touchpad.verdict, "results.touchpad"),
      coverage: number(touchpad.coverage, "results.touchpad"),
    },
  };
};

const parseController = (value: unknown): ControllerInfo => {
  const fields = object(value, "controller");
  const optionalText = (key: string) =>
    fields[key] === null ? null : text(fields[key], `controller.${key}`);
  const battery =
    fields.battery === null ? null : object(fields.battery, "battery");
  return {
    model: "dualshock4",
    source: "linux",
    capabilities: FULL_DUALSHOCK4,
    name: text(fields.name, "controller.name"),
    hardwareVersion: optionalText("hardwareVersion"),
    firmwareVersion: optionalText("firmwareVersion"),
    connection: oneOf(
      fields.connection,
      ["usb", "bluetooth"],
      "controller.connection"
    ),
    battery: battery && {
      level: number(battery.level, "battery.level"),
      charging: boolean(battery.charging, "battery.charging"),
    },
  };
};

export const parseReportId = (value: unknown): string => {
  if (typeof value !== "string" || !REPORT_ID.test(value)) {
    fail("id");
  }
  return value;
};

/**
 * Remonta o laudo campo a campo. Um campo fora do contrato, como um número de
 * série, não passa daqui.
 */
export const parseReport = (value: unknown): Report => {
  const fields = object(value, "laudo");
  if (fields.schema !== 1) {
    fail("schema");
  }
  const createdAt = text(fields.createdAt, "createdAt");
  if (Number.isNaN(Date.parse(createdAt))) {
    fail("createdAt");
  }
  const opinion = object(fields.opinion, "opinion");
  return {
    schema: 1,
    id: parseReportId(fields.id),
    createdAt,
    controller: parseController(fields.controller),
    results: parseResults(fields.results),
    opinion: {
      headline: text(opinion.headline, "opinion.headline"),
      findings: array(opinion.findings, "opinion.findings", (item, path) => {
        const finding = object(item, path);
        return {
          severity: oneOf(finding.severity, SEVERITIES, path),
          text: text(finding.text, path),
        };
      }),
      nextSteps: array(opinion.nextSteps, "opinion.nextSteps", text),
    },
  };
};
