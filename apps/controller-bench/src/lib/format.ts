import { formatAxis as formatAxisIn } from "@lab/ui/components/manual/stick-plot";

import { getLocale } from "@/paraglide/runtime.js";

/**
 * In the visitor's time zone unless told otherwise. In components that render
 * on the server, use `useFormatDate`: the server does not know that time zone.
 */
export const formatDate = (iso: string, timeZone?: string) =>
  new Intl.DateTimeFormat(getLocale(), {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  }).format(new Date(iso));

export const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export const decimalMark = () => (getLocale() === "pt-BR" ? "," : ".");

/** A stick axis with its sign, in the current locale. */
export const formatAxis = (value: number) => formatAxisIn(value, decimalMark());

/**
 * The name without the ids browsers add to it: "Pad (Vendor: 045e Product:
 * 02fd)" in Chromium and "045e-02fd-Pad" in Firefox.
 */
export const shortName = (name: string) =>
  name
    .replace(/\s*\([^()]*Vendor:[^()]*\)$/u, "")
    .replace(/^[\da-f]{1,4}-[\da-f]{1,4}-/iu, "") || name;

/** Milliseconds: a decimal only where it says something. */
export const formatMs = (ms: number) =>
  new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: ms < 20 ? 1 : 0,
    style: "unit",
    unit: "millisecond",
  }).format(ms);

export const formatWhole = (value: number) =>
  new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 0 }).format(
    value
  );
