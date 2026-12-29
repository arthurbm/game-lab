/**
 * Makes the app read the theme straight from registry.json, without a copy.
 * Whoever installs with `shadcn add` gets the same variables from the CLI.
 */
import plugin from "tailwindcss/plugin";

import registry from "../registry.json" with { type: "json" };

type CssRules = Record<string, Record<string, unknown>>;

const theme = registry.items.find((item) => item.name === "manual-theme");
if (!theme?.css) {
  throw new Error("registry.json needs the manual-theme item");
}

const toVars = (vars: Record<string, string>) =>
  Object.fromEntries(Object.entries(vars).map(([k, v]) => [`--${k}`, v]));

/** { "color-signal": "…" } with the prefix "color-" becomes { signal: "…" }. */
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
      // Font @imports live in src/styles/globals.css: a plugin cannot emit them.
    }
  },
  { theme: { extend: { colors: pick("color-"), fontFamily: fonts } } }
);
