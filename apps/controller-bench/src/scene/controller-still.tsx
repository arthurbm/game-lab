import type { CSSProperties } from "react";

import type { DrawnModel } from "./models/types";

/** The theme's tokens, for the file's own variables. */
const THEME = {
  "--still-body": "var(--card)",
  "--still-ink": "var(--rule)",
  "--still-part": "var(--secondary)",
  "--still-shade": "var(--muted)",
} as CSSProperties;

/**
 * The controller at rest as a light vector file, in the scene's first pose. It
 * needs no JavaScript: it stands in for the scene until that is ready, and for
 * good where WebGL is missing.
 */
export const ControllerStill = ({
  model,
  className,
  style,
}: {
  model: DrawnModel;
  className?: string;
  style?: CSSProperties;
}) => (
  <svg
    aria-hidden="true"
    className={className}
    // Same frame as the camera's first pose: see scripts/model/still.ts.
    viewBox="0 0 1180 740"
    style={{ ...THEME, ...style }}
  >
    <use href={`/models/${model}.svg#still`} />
  </svg>
);
