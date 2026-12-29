import type { ButtonId, ControllerModel } from "@lab/controller/contract";
import type { CalloutSide } from "@lab/ui/components/manual/callout";
import type { StampTone } from "@lab/ui/components/manual/stamp";

import type { Results, Step, Verdict } from "@/diagnosis/contract";
import type { PartId } from "@/scene/contract";

export interface Part {
  /** Número de posição na figura e na relação de peças. */
  position: number;
  /** Âncora na cena. */
  id: PartId;
  button: ButtonId;
  name: string;
  side: CalloutSide;
}

/** Ordem de leitura da figura: esquerda, direita e centro. */
export const PARTS: Part[] = [
  { id: "l1", button: "l1", name: "L1", side: "left" },
  { id: "l2", button: "l2", name: "L2", side: "left" },
  { id: "share", button: "share", name: "Share", side: "left" },
  { id: "dpadUp", button: "dpadUp", name: "Direcional ↑", side: "left" },
  { id: "dpadLeft", button: "dpadLeft", name: "Direcional ←", side: "left" },
  { id: "dpadRight", button: "dpadRight", name: "Direcional →", side: "left" },
  { id: "dpadDown", button: "dpadDown", name: "Direcional ↓", side: "left" },
  { id: "stick-left", button: "l3", name: "L3", side: "left" },
  { id: "r1", button: "r1", name: "R1", side: "right" },
  { id: "r2", button: "r2", name: "R2", side: "right" },
  { id: "options", button: "options", name: "Options", side: "right" },
  { id: "triangle", button: "triangle", name: "Triângulo", side: "right" },
  { id: "circle", button: "circle", name: "Círculo", side: "right" },
  { id: "square", button: "square", name: "Quadrado", side: "right" },
  { id: "cross", button: "cross", name: "Xis", side: "right" },
  { id: "stick-right", button: "r3", name: "R3", side: "right" },
  { id: "touchpad", button: "touchpad", name: "Touchpad", side: "top" },
  { id: "ps", button: "ps", name: "Botão PS", side: "bottom" },
].map((part, index) => ({ ...part, position: index + 1 }) as Part);

export const PART_BY_BUTTON = Object.fromEntries(
  PARTS.map((part) => [part.button, part])
) as Record<ButtonId, Part>;

export const VERDICT_TONES: Record<Verdict, StampTone> = {
  approved: "ok",
  intermittent: "attention",
  "no-response": "fault",
  "out-of-spec": "offspec",
  untested: "untested",
};

export const stepPart = (step: Step): PartId | null => {
  switch (step.kind) {
    case "rest": {
      return null;
    }
    case "button": {
      return PART_BY_BUTTON[step.button].id;
    }
    case "trigger": {
      return step.trigger;
    }
    case "stick": {
      return `stick-${step.stick}`;
    }
    case "touchpad": {
      return "touch-surface";
    }
  }
};

const STICK_NAMES = { left: "Analógico esquerdo", right: "Analógico direito" };

export const stepName = (
  step: Step,
  model: ControllerModel = "dualshock4"
): string => {
  switch (step.kind) {
    case "rest": {
      return "Repouso";
    }
    case "button": {
      return buttonName(step.button, model);
    }
    case "trigger": {
      return `Curso do ${step.trigger.toUpperCase()}`;
    }
    case "stick": {
      return STICK_NAMES[step.stick];
    }
    case "touchpad": {
      return "Superfície do touchpad";
    }
  }
};

/** Every UI name goes through these two, so labels follow the model and locale. */
export const buttonName = (
  button: ButtonId,
  _model: ControllerModel = "dualshock4"
): string => PART_BY_BUTTON[button].name;

export const stepKey = (step: Step): string => {
  switch (step.kind) {
    case "rest":
    case "touchpad": {
      return step.kind;
    }
    case "button": {
      return `button-${step.button}`;
    }
    case "trigger": {
      return `trigger-${step.trigger}`;
    }
    case "stick": {
      return `stick-${step.stick}`;
    }
  }
};

/** Repouso não tem veredito próprio: só acusa botão preso. */
export const stepVerdict = (step: Step, results: Results): Verdict => {
  switch (step.kind) {
    case "rest": {
      return Object.values(results.buttons).some((b) => b.stuck)
        ? "out-of-spec"
        : "approved";
    }
    case "button": {
      return results.buttons[step.button].verdict;
    }
    case "trigger": {
      return results.triggers[step.trigger].verdict;
    }
    case "stick": {
      return results.sticks[step.stick].verdict;
    }
    case "touchpad": {
      return results.touchpad.verdict;
    }
  }
};

/** Tudo que o teste cobre, na ordem da folha de verificação. */
export const CHECKLIST: Step[] = [
  ...PARTS.map((part): Step => ({ kind: "button", button: part.button })),
  { kind: "trigger", trigger: "l2" },
  { kind: "trigger", trigger: "r2" },
  { kind: "stick", stick: "left" },
  { kind: "stick", stick: "right" },
  { kind: "touchpad" },
];

/** Passos a refazer. O repouso entra junto quando a falha depende dele. */
export const failedSteps = (results: Results): Step[] => {
  const failed = CHECKLIST.filter(
    (step) => stepVerdict(step, results) !== "approved"
  );
  const needsRest =
    failed.some((step) => step.kind === "stick") ||
    Object.values(results.buttons).some((b) => b.stuck);
  return needsRest ? [{ kind: "rest" }, ...failed] : failed;
};

const SEVERITY: Verdict[] = [
  "no-response",
  "out-of-spec",
  "intermittent",
  "untested",
  "approved",
];

const worst = (verdicts: Verdict[]) =>
  SEVERITY.find((v) => verdicts.includes(v)) ?? "untested";

/** Cor de cada peça na cena. Peça com dois testes mostra o pior. */
export const sceneVerdicts = (
  results: Results
): Partial<Record<PartId, Verdict>> => {
  const { buttons, triggers, sticks, touchpad } = results;
  const map: Partial<Record<PartId, Verdict>> = {};
  for (const part of PARTS) {
    map[part.id] = buttons[part.button].verdict;
  }
  map.l2 = worst([buttons.l2.verdict, triggers.l2.verdict]);
  map.r2 = worst([buttons.r2.verdict, triggers.r2.verdict]);
  map["stick-left"] = worst([buttons.l3.verdict, sticks.left.verdict]);
  map["stick-right"] = worst([buttons.r3.verdict, sticks.right.verdict]);
  map.l3 = map["stick-left"];
  map.r3 = map["stick-right"];
  map.touchpad = worst([buttons.touchpad.verdict, touchpad.verdict]);
  map["touch-surface"] = map.touchpad;
  return map;
};

export const countVerdicts = (results: Results): Record<Verdict, number> => {
  const counts: Record<Verdict, number> = {
    approved: 0,
    intermittent: 0,
    "no-response": 0,
    "out-of-spec": 0,
    untested: 0,
  };
  for (const step of CHECKLIST) {
    counts[stepVerdict(step, results)]++;
  }
  return counts;
};

/** Carimbo do controle inteiro, pelo pior item. */
export const overallStamp = (
  results: Results
): {
  tone: StampTone;
  label: string;
} => {
  const verdict = worst(CHECKLIST.map((step) => stepVerdict(step, results)));
  const label =
    verdict === "approved"
      ? "Aprovado"
      : verdict === "untested"
        ? "Incompleto"
        : "Com falha";
  return { tone: VERDICT_TONES[verdict], label };
};
