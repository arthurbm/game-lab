import type { Step } from "@/diagnosis/contract";

interface Request {
  verb: string;
  /** Em letra de cartaz, para ler de longe. */
  target: string;
  how: string;
}

const DPAD = {
  dpadUp: "cima",
  dpadDown: "baixo",
  dpadLeft: "esquerda",
  dpadRight: "direita",
};

const HOW: Partial<Record<string, string>> = {
  l1: "O de cima, atrás do controle, do lado esquerdo.",
  r1: "O de cima, atrás do controle, do lado direito.",
  l2: "O gatilho de baixo, atrás do controle, do lado esquerdo.",
  r2: "O gatilho de baixo, atrás do controle, do lado direito.",
  l3: "Aperte o analógico esquerdo para baixo até ouvir o clique.",
  r3: "Aperte o analógico direito para baixo até ouvir o clique.",
  share: "O botão pequeno à esquerda do touchpad.",
  options: "O botão pequeno à direita do touchpad.",
  ps: "O botão redondo no centro, entre os analógicos.",
  touchpad: "Aperte a superfície até ouvir o clique.",
};

const NAMES: Partial<Record<string, string>> = {
  cross: "Xis",
  circle: "Círculo",
  square: "Quadrado",
  triangle: "Triângulo",
  share: "Share",
  options: "Options",
  ps: "Botão PS",
  touchpad: "Touchpad",
};

export const requestFor = (step: Step): Request => {
  switch (step.kind) {
    case "rest": {
      return {
        verb: "Não toque em nada",
        target: "Solte o controle",
        how: "Deixe o controle parado na mesa. O teste mede o que ele envia sozinho.",
      };
    }
    case "button": {
      const { button } = step;
      const how = HOW[button] ?? "Aperte e solte, uma vez para cada pedido.";
      if (button in DPAD) {
        return {
          verb: "Aperte",
          target: `Direcional ${DPAD[button as keyof typeof DPAD]}`,
          how,
        };
      }
      return {
        verb: "Aperte",
        target: NAMES[button] ?? button.toUpperCase(),
        how,
      };
    }
    case "trigger": {
      return {
        verb: "Aperte até o fundo e solte",
        target: `Gatilho ${step.trigger.toUpperCase()}`,
        how: "Devagar, do começo ao fim do curso. O ponteiro deve chegar a 100%.",
      };
    }
    case "stick": {
      return {
        verb: "Gire encostando na borda",
        target: `Analógico ${step.stick === "left" ? "esquerdo" : "direito"}`,
        how: "Dê duas voltas completas, sem pressa.",
      };
    }
    case "touchpad": {
      return {
        verb: "Passe o dedo por toda a área",
        target: "Touchpad",
        how: "Vá de um canto ao outro, como quem pinta a superfície.",
      };
    }
  }
};
