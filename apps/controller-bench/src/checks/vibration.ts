/** What the visitor felt, since no software can feel it for them. Pure. */

export const MOTORS = ["strong", "weak", "both"] as const;
export type MotorChoice = (typeof MOTORS)[number];

/** Whether each request was felt. Absent means not answered yet. */
export type Answers = Partial<Record<MotorChoice, boolean>>;

export const STRENGTHS: Record<MotorChoice, { strong: number; weak: number }> =
  {
    both: { strong: 1, weak: 1 },
    strong: { strong: 1, weak: 0 },
    weak: { strong: 0, weak: 1 },
  };

export type VibrationFinding =
  | "all-felt"
  | "none-felt"
  | "strong-missing"
  | "weak-missing"
  /** One motor felt, the other not tried. */
  | "one-felt"
  /** Felt together, but that does not say which one moved. */
  | "together-only";

/** null until something was answered. */
export const judgeVibration = ({
  both,
  ...answers
}: Answers): VibrationFinding | null => {
  // Nothing felt with both on means neither one was felt.
  const missing = both === false ? false : undefined;
  const strong = answers.strong ?? missing;
  const weak = answers.weak ?? missing;
  if (strong && weak) {
    return "all-felt";
  }
  if (strong === false && weak === false) {
    return both ? "together-only" : "none-felt";
  }
  if (strong === false) {
    return "strong-missing";
  }
  if (weak === false) {
    return "weak-missing";
  }
  if (strong || weak) {
    return "one-felt";
  }
  return both ? "together-only" : null;
};
