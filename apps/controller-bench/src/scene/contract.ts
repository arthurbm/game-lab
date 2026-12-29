import type { ButtonId, StickId, TriggerId } from "@lab/controller/contract";

import type { Verdict } from "@/diagnosis/contract";

/** Peças que a cena sabe destacar, colorir e ancorar. */
export type PartId =
  | ButtonId
  | `stick-${StickId}`
  | "touch-surface"
  | "lightbar";

/** Cores resolvidas (não variáveis CSS), porque o Three.js não lê CSS. */
export interface ScenePalette {
  paper: string;
  ink: string;
  body: string;
  bodyShade: string;
  part: string;
  active: string;
  target: string;
  verdicts: Record<Verdict, string>;
}

/** Posição da peça em pixels, relativa ao canto superior esquerdo da cena. */
export interface Anchor {
  x: number;
  y: number;
  /** false quando a peça está virada para trás ou fora do quadro. */
  visible: boolean;
}

export type Anchors = Partial<Record<PartId, Anchor>>;

export interface ControllerSceneProps {
  palette: ScenePalette;
  /** Peça que o teste está pedindo agora: pulsa na cor `target`. */
  target?: PartId | null;
  /** Colore cada peça pelo resultado do teste. */
  verdicts?: Partial<Record<PartId, Verdict>>;
  /**
   * "live": reage ao controle, inclusive à inclinação dele.
   * "guided": câmera vai até a peça pedida, inclusive L1/L2/R1/R2 atrás.
   * "static": parado, para o laudo.
   */
  view: "live" | "guided" | "static";
  /** Gira o modelo junto com o controle físico. Só vale em "live". */
  followMotion?: boolean;
  /** Vista explodida: 0 montado, 1 com as peças afastadas. */
  explode?: number;
  /** Chamado a cada quadro. Não chame setState aqui: escreva em refs. */
  onAnchors?: (anchors: Anchors) => void;
  className?: string;
}

export type { StickId, TriggerId };
