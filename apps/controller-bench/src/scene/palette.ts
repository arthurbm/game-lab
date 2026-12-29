import { Color, LinearSRGBColorSpace } from "three";

import type { Verdict } from "@/diagnosis/contract";

import type { ScenePalette } from "./contract";

export interface InkPalette {
  paper: Color;
  ink: Color;
  body: Color;
  bodyShade: Color;
  part: Color;
  active: Color;
  target: Color;
  verdicts: Record<Verdict, Color>;
}

let probe: CanvasRenderingContext2D | null = null;

/**
 * The browser converts the colour, so any CSS format works, even oklch. The
 * drawing is flat: we use the sRGB values as they are, with no linear light.
 */
const readColor = (css: string) => {
  probe ??= Object.assign(document.createElement("canvas"), {
    width: 1,
    height: 1,
  }).getContext("2d", { willReadFrequently: true });
  if (!probe) {
    return new Color().setStyle(css, LinearSRGBColorSpace);
  }
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return new Color().setRGB(r / 255, g / 255, b / 255, LinearSRGBColorSpace);
};

export const readPalette = (palette: ScenePalette): InkPalette => {
  const verdicts = Object.fromEntries(
    Object.entries(palette.verdicts).map(([k, v]) => [k, readColor(v)])
  ) as Record<Verdict, Color>;
  return {
    paper: readColor(palette.paper),
    ink: readColor(palette.ink),
    body: readColor(palette.body),
    bodyShade: readColor(palette.bodyShade),
    part: readColor(palette.part),
    active: readColor(palette.active),
    target: readColor(palette.target),
    verdicts,
  };
};
