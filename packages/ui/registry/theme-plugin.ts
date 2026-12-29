/**
 * Faz o app consumir o tema direto do registry.json, sem cópia.
 * Quem instala por `shadcn add` recebe as mesmas variáveis pelo CLI.
 */
import plugin from "tailwindcss/plugin";

import registry from "../registry.json" with { type: "json" };

type CssRules = Record<string, Record<string, unknown>>;

const theme = registry.items.find((item) => item.name === "manual-theme");
if (!theme?.css) {
  throw new Error("registry.json precisa do item manual-theme");
}

const toVars = (vars: Record<string, string>) =>
  Object.fromEntries(Object.entries(vars).map(([k, v]) => [`--${k}`, v]));

/** { "color-signal": "…" } com prefixo "color-" vira { signal: "…" }. */
const pick = (prefix: string) =>
  Object.fromEntries(
    Object.entries(theme.cssVars.theme)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => [key.slice(prefix.length), value])
  );

const fonts = pick("font-");

export default plugin(
  ({ addBase, addUtilities }) => {
    addBase({
      ":root": {
        ...toVars(theme.cssVars.light),
        ...Object.fromEntries(
          Object.entries(fonts).map(([k, v]) => [`--font-${k}`, v])
        ),
      },
      ".dark": toVars(theme.cssVars.dark),
    });
    for (const [rule, body] of Object.entries(theme.css as CssRules)) {
      if (rule === "@layer base") {
        addBase(body as never);
      } else if (rule.startsWith("@utility ")) {
        addUtilities({ [`.${rule.slice(9)}`]: body } as never);
      } else if (rule.startsWith("@keyframes")) {
        addBase({ [rule]: body } as never);
      }
      // Os @import de fonte ficam em src/styles.css: plugin não emite import.
    }
  },
  { theme: { extend: { colors: pick("color-"), fontFamily: fonts } } }
);
