/**
 * What counts as a report. Everything that enters the history passes here: a test
 * that just ended, a file from the owner, a file from someone else.
 */

import {
  BUTTONS,
  CONTROLLER_MODELS,
  FULL_DUALSHOCK4,
  SOURCES,
} from "@lab/controller/contract";
import { Effect, Schema, SchemaGetter } from "effect";

import { VERDICTS } from "@/diagnosis/contract";
import type { Report } from "@/diagnosis/contract";

import { ReportError } from "./problem";

/** The format of Report.id. It becomes a file name and a URL. */
const REPORT_ID = /^\d{4}-\d{2}-\d{2}-\d{6}$/u;
/** A Bluetooth address, with ":" or "-" between the pairs, or nothing. */
const DEVICE_ADDRESS = /\b[0-9a-f]{2}(?:[:-]?[0-9a-f]{2}){5}\b/giu;

const MAX_TEXT = 2000;

/** Reports are shared: no text carries the controller's address into storage. */
const SafeText = Schema.String.check(Schema.isMaxLength(MAX_TEXT)).pipe(
  Schema.decode({
    decode: SchemaGetter.transform((text: string) =>
      text.replace(DEVICE_ADDRESS, "[removed]")
    ),
    encode: SchemaGetter.passthrough<string>(),
  })
);

/** Always stored as UTC, so sorting the text sorts the dates. */
const Timestamp = Schema.String.check(
  Schema.isMaxLength(64),
  Schema.makeFilter((text) => !Number.isNaN(Date.parse(text)))
).pipe(
  Schema.decode({
    decode: SchemaGetter.transform((text: string) =>
      new Date(text).toISOString()
    ),
    encode: SchemaGetter.passthrough<string>(),
  })
);

const VerdictSchema = Schema.Literals(VERDICTS);

const ResultsSchema = Schema.Struct({
  buttons: Schema.Record(
    Schema.Literals(BUTTONS),
    Schema.Struct({
      answered: Schema.Finite,
      asked: Schema.Finite,
      bounces: Schema.Finite,
      stuck: Schema.Boolean,
      verdict: VerdictSchema,
    })
  ),
  sticks: Schema.Record(
    Schema.Literals(["left", "right"]),
    Schema.Struct({
      range: Schema.Struct({
        maxX: Schema.Finite,
        maxY: Schema.Finite,
        minX: Schema.Finite,
        minY: Schema.Finite,
      }),
      rest: Schema.Struct({
        noise: Schema.Finite,
        x: Schema.Finite,
        y: Schema.Finite,
      }),
      verdict: VerdictSchema,
    })
  ),
  touchpad: Schema.Struct({ coverage: Schema.Finite, verdict: VerdictSchema }),
  triggers: Schema.Record(
    Schema.Literals(["l2", "r2"]),
    Schema.Struct({
      max: Schema.Finite,
      rest: Schema.Finite,
      verdict: VerdictSchema,
    })
  ),
});

const identity = {
  battery: Schema.NullOr(
    Schema.Struct({ charging: Schema.Boolean, level: Schema.Finite })
  ),
  firmwareVersion: Schema.NullOr(SafeText),
  hardwareVersion: Schema.NullOr(SafeText),
  name: SafeText,
};

const shared = {
  createdAt: Timestamp,
  id: Schema.String.check(Schema.isPattern(REPORT_ID)),
  results: ResultsSchema,
};

/** Unknown fields, such as a serial number, are dropped on the way in. */
export const ReportSchema = Schema.Struct({
  ...shared,
  controller: Schema.Struct({
    ...identity,
    capabilities: Schema.Struct({
      analogTriggers: Schema.Boolean,
      buttons: Schema.mutable(Schema.Array(Schema.Literals(BUTTONS))).check(
        Schema.isMaxLength(BUTTONS.length)
      ),
      motion: Schema.Boolean,
      rumble: Schema.Boolean,
      touchpad: Schema.Boolean,
    }),
    connection: Schema.Literals(["usb", "bluetooth", "unknown"]),
    model: Schema.Literals(CONTROLLER_MODELS),
    modelGuessed: Schema.optional(Schema.Boolean),
    source: Schema.Literals(SOURCES),
  }),
  schema: Schema.Literal(2),
});

/**
 * The first format, written by the Linux bench when it only knew the DualShock 4.
 * It stored the opinion as Portuguese text, which is dropped: the results are
 * enough to write it again.
 */
const FirstReportSchema = Schema.Struct({
  ...shared,
  controller: Schema.Struct({
    ...identity,
    connection: Schema.Literals(["usb", "bluetooth"]),
  }),
  schema: Schema.Literal(1),
});

const isFirstFormat = Schema.is(Schema.Struct({ schema: Schema.Literal(1) }));
const decodeFirst = Schema.decodeUnknownEffect(FirstReportSchema);
const decodeCurrent = Schema.decodeUnknownEffect(ReportSchema);

/** Accepts both formats and always returns the current one. */
export const parseReport = (
  input: unknown
): Effect.Effect<Report, ReportError> => {
  const decoded: Effect.Effect<Report, Schema.SchemaError> = isFirstFormat(
    input
  )
    ? Effect.map(decodeFirst(input), (report) => ({
        ...report,
        controller: {
          ...report.controller,
          capabilities: FULL_DUALSHOCK4,
          model: "dualshock4",
          source: "linux",
        },
        schema: 2,
      }))
    : decodeCurrent(input);
  return Effect.mapError(
    decoded,
    (cause) => new ReportError({ cause, reason: "invalid" })
  );
};
