import { useMemo } from "react";

import type { ScenePalette } from "@/scene/contract";
import { useUiStore } from "@/stores/ui";
import type { Theme } from "@/stores/ui";

const palettes = new Map<Theme, ScenePalette>();

/** The store switches the page's class before it announces the theme. */
const readTokens = (theme: Theme): ScenePalette => {
  const known = palettes.get(theme);
  if (known) {
    return known;
  }
  const styles = getComputedStyle(document.documentElement);
  const color = (token: string) => styles.getPropertyValue(`--${token}`).trim();
  const palette: ScenePalette = {
    active: color("signal"),
    body: color("card"),
    bodyShade: color("muted"),
    ink: color("rule"),
    paper: color("background"),
    part: color("secondary"),
    target: color("signal"),
    verdicts: {
      approved: color("ok"),
      intermittent: color("attention"),
      "no-response": color("fault"),
      "out-of-spec": color("offspec"),
      untested: color("untested"),
    },
  };
  palettes.set(theme, palette);
  return palette;
};

/** The current theme's tokens. Browser only; the scene converts the colours. */
export const useScenePalette = (): ScenePalette => {
  const theme = useUiStore((state) => state.theme);
  return useMemo(() => readTokens(theme), [theme]);
};
