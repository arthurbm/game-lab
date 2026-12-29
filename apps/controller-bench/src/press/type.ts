/** The lettering of the print. Inline styles, because exported files have no CSS. */

import type { CSSProperties } from "react";

import { PAPER } from "./inks";

export const POSTER: CSSProperties = {
  fontFamily: "'Archivo Variable', 'Arial Narrow', sans-serif",
  fontStretch: "62%",
  fontWeight: 800,
};
export const PLATE: CSSProperties = {
  fontFamily: "'Archivo Variable', Arial, sans-serif",
  fontStretch: "105%",
  fontWeight: 650,
};
export const READING: CSSProperties = {
  fontFamily: "'Azeret Mono Variable', ui-monospace, monospace",
  fontWeight: 500,
};
/** Keeps text readable over the lines behind it. */
export const HALO = {
  paintOrder: "stroke",
  stroke: PAPER,
  strokeLinejoin: "round",
  strokeWidth: 9,
} as const;
