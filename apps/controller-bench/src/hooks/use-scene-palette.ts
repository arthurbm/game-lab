import { useMemo } from "react";

import type { ScenePalette } from "@/scene/contract";
import { useUiStore } from "@/stores/ui";

/** Lê os tokens do tema em uso. Só no navegador; a cena converte as cores. */
export const useScenePalette = (): ScenePalette => {
  const theme = useUiStore((state) => state.theme);
  return useMemo(() => {
    void theme;
    const styles = getComputedStyle(document.documentElement);
    const color = (token: string) =>
      styles.getPropertyValue(`--${token}`).trim();
    return {
      paper: color("background"),
      ink: color("rule"),
      body: color("card"),
      bodyShade: color("muted"),
      part: color("secondary"),
      active: color("signal"),
      target: color("signal"),
      verdicts: {
        approved: color("ok"),
        intermittent: color("attention"),
        "no-response": color("fault"),
        "out-of-spec": color("offspec"),
        untested: color("untested"),
      },
    };
  }, [theme]);
};
