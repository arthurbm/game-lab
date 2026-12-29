/** Plain geometric symbols, 256 x 256, that more than one controller uses. */
import { lettering } from "../print";

export const TRIANGLE = `<path d="M128 34L222 196H34Z"/>`;
export const CIRCLE = `<circle cx="128" cy="128" r="88"/>`;
export const CROSS = `<path d="M50 50L206 206M206 50L50 206"/>`;
export const SQUARE = `<rect x="48" y="48" width="160" height="160"/>`;
/** Stands in for the maker's logo on the central button. */
export const RING = `<circle cx="128" cy="128" r="76" stroke-width="22"/><circle cx="128" cy="128" r="20" fill="#fff" stroke="none"/>`;

/** One letter, or a short name, centred in the cell. */
export const name = (text: string, height = 126) =>
  lettering(text, 128, 128, height, height / 7);

export const PLUS = `<path stroke-width="34" d="M128 44V212M44 128H212"/>`;
export const MINUS = `<path stroke-width="34" d="M44 128H212"/>`;
