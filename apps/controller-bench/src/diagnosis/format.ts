/** Numbers, lists and dates of a report, in the current locale. */

import { getLocale } from "@/paraglide/runtime.js";

export const formatPercent = (fraction: number): string =>
  new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: 0,
    style: "percent",
  }).format(fraction);

/** A stick axis. The sign is always there, so columns line up. */
export const formatAxis = (value: number): string =>
  new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
    signDisplay: "always",
  })
    // Avoids "-0.00".
    .format(Math.round(value * 100) / 100 + 0);

export const formatSigned = (value: number): string =>
  new Intl.NumberFormat(getLocale(), { signDisplay: "exceptZero" }).format(
    value
  );

export const formatList = (items: string[]): string =>
  new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(items);

/** In the reader's time zone, so only call it in the browser. */
export const formatDateTime = (iso: string): string =>
  new Intl.DateTimeFormat(getLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
