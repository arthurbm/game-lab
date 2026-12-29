import { expect, test } from "bun:test";

import { judgeVibration } from "./vibration";
import type { Answers, VibrationFinding } from "./vibration";

const CASES: [Answers, VibrationFinding | null][] = [
  [{}, null],
  [{ strong: true, weak: true }, "all-felt"],
  [{ strong: false, weak: true }, "strong-missing"],
  [{ strong: false }, "strong-missing"],
  [{ strong: true, weak: false }, "weak-missing"],
  [{ strong: true }, "one-felt"],
  [{ both: true }, "together-only"],
  [{ both: false }, "none-felt"],
  [{ both: false, strong: true }, "weak-missing"],
  [{ both: true, strong: false, weak: false }, "together-only"],
  [{ strong: false, weak: false }, "none-felt"],
];

test.each(CASES)("%j", (answers, finding) => {
  expect(judgeVibration(answers)).toBe(finding);
});
