import { BUTTONS } from "@lab/controller/contract";

import type { PartId } from "./contract";

/** Every part any controller can have. A model draws only some of them. */
export const PART_IDS: PartId[] = [
  ...BUTTONS,
  "stick-left",
  "stick-right",
  "touch-surface",
  "lightbar",
];
