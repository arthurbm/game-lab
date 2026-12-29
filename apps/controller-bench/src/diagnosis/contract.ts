import type {
  ButtonId,
  ControllerFrame,
  ControllerInfo,
  StickId,
  TriggerId,
} from "@lab/controller/contract";

export type Verdict =
  | "approved"
  | "intermittent"
  | "no-response"
  | "out-of-spec"
  | "untested";

export const VERDICT_LABELS: Record<Verdict, string> = {
  approved: "Aprovado",
  intermittent: "Intermitente",
  "no-response": "Sem resposta",
  "out-of-spec": "Fora do padrão",
  untested: "Não testado",
};

export type Step =
  | { kind: "rest" }
  | { kind: "button"; button: ButtonId }
  | { kind: "trigger"; trigger: TriggerId }
  | { kind: "stick"; stick: StickId }
  | { kind: "touchpad" };

export interface ButtonResult {
  verdict: Verdict;
  /** Pedidos feitos e quantos foram atendidos dentro do prazo. */
  asked: number;
  answered: number;
  /** Repiques: descidas repetidas rápido demais para serem um dedo. */
  bounces: number;
  /** Estava pressionado sem ninguém tocar, na medição de repouso. */
  stuck: boolean;
}

export interface TriggerResult {
  verdict: Verdict;
  rest: number;
  max: number;
}

export interface StickResult {
  verdict: Verdict;
  /** Posição média e tremor em repouso, na escala de -1 a 1. */
  rest: { x: number; y: number; noise: number };
  range: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface TouchpadResult {
  verdict: Verdict;
  /** Fração da grade do touchpad percorrida, de 0 a 1. */
  coverage: number;
}

export interface Results {
  buttons: Record<ButtonId, ButtonResult>;
  triggers: Record<TriggerId, TriggerResult>;
  sticks: Record<StickId, StickResult>;
  touchpad: TouchpadResult;
}

/** Estado imutável do teste guiado. O motor é puro: sem relógio e sem DOM. */
export interface Session {
  steps: Step[];
  /** Igual a steps.length quando o teste termina. */
  index: number;
  phase: "running" | "paused" | "done";
  /** 0 a 1 dentro do passo atual. */
  stepProgress: number;
  /** Em passos de botão: qual pedido está ativo (0, 1, 2) e quanto do prazo resta (0 a 1). */
  pulse: { index: number; total: number; timeLeft: number } | null;
  /** true quando o motor espera soltar tudo antes de pedir de novo. */
  waitingRelease: boolean;
  results: Results;
  /** Área interna do motor. A UI não lê. */
  scratch: unknown;
}

export interface DiagnosisEngine {
  createSession: (steps?: Step[]) => Session;
  /** Chamado a cada frame. Usa apenas frame.t como relógio. */
  advance: (session: Session, frame: ControllerFrame) => Session;
  skip: (session: Session) => Session;
  pause: (session: Session) => Session;
  resume: (session: Session) => Session;
  /** Refaz só os passos dados, mantendo o resto dos resultados. */
  retest: (session: Session, steps: Step[]) => Session;
  buildReport: (
    session: Session,
    info: ControllerInfo,
    createdAt: Date
  ) => Report;
}

/** Parecer sobre o estado de cada entrada de um controle em uma data. */
export interface Report {
  schema: 1;
  /** Seguro como nome de arquivo e em URL. Ex.: "2026-12-28-181530". */
  id: string;
  createdAt: string;
  controller: ControllerInfo;
  results: Results;
  /** Parecer em PT-BR, gerado por regras. */
  opinion: {
    headline: string;
    findings: { severity: "ok" | "attention" | "fault"; text: string }[];
    nextSteps: string[];
  };
}
