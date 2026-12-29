/**
 * Redige o laudo por regras. O motor só vê sintomas, então as causas são sempre
 * ditas como prováveis.
 *
 * O que as regras supõem da montagem do DualShock 4: uma película condutiva única
 * leva os contatos das faces, do direcional, de L1/L2/R1/R2, de Share, Options e
 * do Botão PS. L3 e R3 ficam dentro do módulo de cada analógico. O clique do
 * touchpad fica na placa do próprio touchpad.
 */

import { BUTTONS, BUTTON_LABELS } from "@lab/controller/contract";
import type {
  ButtonId,
  ControllerInfo,
  StickId,
  TriggerId,
} from "@lab/controller/contract";

import type {
  ButtonResult,
  Report,
  Results,
  Session,
  Verdict,
} from "./contract";
import { isNoisy, isOffCenter, shortDirections } from "./results";
import { TRIGGER_FULL_MIN, TRIGGER_REST_MAX } from "./thresholds";

type Opinion = Report["opinion"];
type Finding = Opinion["findings"][number];

const FILM_LEFT: ButtonId[] = [
  "dpadUp",
  "dpadDown",
  "dpadLeft",
  "dpadRight",
  "l1",
  "l2",
  "share",
];
const FILM_RIGHT: ButtonId[] = [
  "cross",
  "circle",
  "square",
  "triangle",
  "r1",
  "r2",
  "options",
];
const FILM: ButtonId[] = [...FILM_LEFT, ...FILM_RIGHT, "ps"];

const STICK_NAMES: Record<StickId, string> = {
  left: "Analógico esquerdo",
  right: "Analógico direito",
};
const STICK_CLICKS: Record<StickId, ButtonId> = { left: "l3", right: "r3" };

const isFault = (verdict: Verdict) =>
  verdict !== "approved" && verdict !== "untested";

const list = new Intl.ListFormat("pt-BR", { type: "conjunction" });
const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;
const percent = (value: number) => `${Math.round(value * 100)}%`;

interface Overview {
  results: Results;
  failedButtons: ButtonId[];
  failedSticks: StickId[];
  failedTriggers: TriggerId[];
  /** Nomes de tudo que não foi aprovado. */
  failedNames: string[];
  untestedNames: string[];
  buttonsTested: boolean;
}

const overview = (results: Results): Overview => {
  const parts: [string, Verdict][] = [
    ...BUTTONS.map((b): [string, Verdict] => [
      BUTTON_LABELS[b],
      results.buttons[b].verdict,
    ]),
    ["Curso do L2", results.triggers.l2.verdict],
    ["Curso do R2", results.triggers.r2.verdict],
    [STICK_NAMES.left, results.sticks.left.verdict],
    [STICK_NAMES.right, results.sticks.right.verdict],
    ["Superfície do touchpad", results.touchpad.verdict],
  ];
  const names = (keep: (verdict: Verdict) => boolean) =>
    parts.filter(([, verdict]) => keep(verdict)).map(([name]) => name);
  return {
    results,
    failedButtons: BUTTONS.filter((b) => isFault(results.buttons[b].verdict)),
    failedSticks: (["left", "right"] as const).filter((id) =>
      isFault(results.sticks[id].verdict)
    ),
    failedTriggers: (["l2", "r2"] as const).filter((id) =>
      isFault(results.triggers[id].verdict)
    ),
    failedNames: names(isFault),
    untestedNames: names((verdict) => verdict === "untested"),
    buttonsTested: BUTTONS.every(
      (b) => results.buttons[b].verdict !== "untested"
    ),
  };
};

const headline = (view: Overview): string => {
  const { failedNames, untestedNames, buttonsTested } = view;
  const total = BUTTONS.length + 5;
  if (untestedNames.length === total) {
    return "Nenhuma entrada foi testada.";
  }
  if (failedNames.length === 0) {
    return untestedNames.length === 0
      ? "Controle aprovado em todas as entradas."
      : `Nenhuma falha no que foi testado. ${count(untestedNames.length, "entrada ficou", "entradas ficaram")} sem teste.`;
  }
  if (failedNames.length === 1) {
    return buttonsTested && untestedNames.length === 0
      ? `Falha isolada: ${failedNames[0]}. Todo o resto foi aprovado.`
      : `Falha encontrada: ${failedNames[0]}. O teste não cobriu o controle inteiro.`;
  }
  if (failedNames.length <= 3) {
    return `${failedNames.length} entradas com falha: ${list.format(failedNames)}.`;
  }
  return `${failedNames.length} entradas com falha.`;
};

const describeButton = (button: ButtonId, result: ButtonResult): Finding => {
  const name = BUTTON_LABELS[button];
  const stuck = result.stuck
    ? " Ele apareceu pressionado sem ninguém tocar, sinal de botão preso ou contato em curto."
    : "";
  if (result.verdict === "no-response") {
    return {
      severity: "fault",
      text: `${name}: não respondeu a nenhum dos ${result.asked} pedidos.${stuck}`,
    };
  }
  const bounces =
    result.bounces > 0
      ? `, com ${count(result.bounces, "repique", "repiques")}`
      : "";
  return {
    severity: "attention",
    text: `${name}: respondeu a ${result.answered} de ${result.asked} pedidos${bounces}.${stuck}`,
  };
};

/** Procura uma causa comum entre os botões que dividem a película. */
const filmFinding = (view: Overview): Finding | null => {
  const failed = FILM.filter((b) => view.failedButtons.includes(b));
  const attention = (text: string): Finding => ({
    severity: "attention",
    text,
  });

  if (failed.length === 0) {
    return null;
  }
  if (failed.length === 1) {
    const [button] = failed;
    if (!view.buttonsTested) {
      return null;
    }
    const name = BUTTON_LABELS[button];
    return attention(
      `Os outros botões ligados à mesma película responderam bem. A falha está isolada em ${name}, o que aponta para o contato de borracha dele ou para o trecho da película embaixo dele. A placa é menos provável.`
    );
  }
  if (failed.length >= FILM.length - 2) {
    return attention(
      "Quase todos os botões da película condutiva falharam juntos. O mais provável é a película mal encaixada na placa, ou danificada perto do conector."
    );
  }
  const left = failed.filter((b) => FILM_LEFT.includes(b)).length;
  const right = failed.filter((b) => FILM_RIGHT.includes(b)).length;
  const side =
    left >= 2 && right === 0
      ? "esquerdo"
      : right >= 2 && left === 0
        ? "direito"
        : null;
  if (side) {
    return attention(
      `As falhas de botão se concentram no lado ${side} da película condutiva. Isso sugere uma causa comum: sujeira, líquido ou uma trilha rompida nessa região.`
    );
  }
  return attention(
    `${count(failed.length, "botão", "botões")} com falha dividem a mesma película condutiva. Uma película gasta ou mal encaixada explica todos de uma vez, melhor do que defeitos separados.`
  );
};

const stickFinding = (view: Overview, id: StickId): Finding | null => {
  const result = view.results.sticks[id];
  const name = STICK_NAMES[id];
  if (result.verdict === "untested") {
    return null;
  }
  if (result.verdict === "approved") {
    return {
      severity: "ok",
      text: `${name}: centro, estabilidade e alcance dentro do esperado.`,
    };
  }
  const click = STICK_CLICKS[id];
  const sameModule = view.failedButtons.includes(click)
    ? ` O clique ${click.toUpperCase()} também falhou, e os dois ficam no mesmo módulo.`
    : "";
  if (result.verdict === "no-response") {
    return {
      severity: "fault",
      text: `${name}: nenhum movimento foi lido.${sameModule}`,
    };
  }

  const reasons: string[] = [];
  if (isOffCenter(result)) {
    reasons.push(
      `em repouso fica a ${percent(Math.hypot(result.rest.x, result.rest.y))} do centro, o que pode mover o jogo sozinho`
    );
  }
  if (isNoisy(result)) {
    reasons.push(`treme ${percent(result.rest.noise)} mesmo parado`);
  }
  const short = shortDirections(result);
  if (short.length > 0) {
    reasons.push(`não chega ao fim do curso ${list.format(short)}`);
  }
  if (reasons.length === 0) {
    reasons.push("não completou o círculo junto à borda");
  }
  return {
    severity: "attention",
    text: `${name}: ${reasons.join("; ")}.${sameModule}`,
  };
};

const triggerFinding = (view: Overview, id: TriggerId): Finding | null => {
  const { verdict, rest, max } = view.results.triggers[id];
  const name = `Curso do ${id.toUpperCase()}`;
  if (verdict === "untested") {
    return null;
  }
  if (verdict === "approved") {
    return { severity: "ok", text: `${name}: vai do solto ao fundo.` };
  }
  if (verdict === "no-response") {
    return { severity: "fault", text: `${name}: nenhum movimento foi lido.` };
  }
  const reasons: string[] = [];
  if (rest > TRIGGER_REST_MAX) {
    reasons.push(`solto, ainda marca ${percent(rest)}`);
  }
  if (max < TRIGGER_FULL_MIN) {
    reasons.push(`no fundo, só chega a ${percent(max)}`);
  }
  return { severity: "attention", text: `${name}: ${reasons.join("; ")}.` };
};

const touchpadFinding = (view: Overview): Finding | null => {
  const { verdict, coverage } = view.results.touchpad;
  if (verdict === "untested") {
    return null;
  }
  if (verdict === "approved") {
    return {
      severity: "ok",
      text: `Superfície do touchpad: leu o dedo em ${percent(coverage)} da área.`,
    };
  }
  if (verdict === "no-response") {
    const click = view.failedButtons.includes("touchpad")
      ? " O clique também falhou, o que aponta para o cabo do touchpad."
      : "";
    return {
      severity: "fault",
      text: `Superfície do touchpad: nenhum toque foi lido.${click}`,
    };
  }
  return {
    severity: "attention",
    text: `Superfície do touchpad: leu o dedo em só ${percent(coverage)} da área. Pode haver uma região morta, ou o dedo não passou por tudo.`,
  };
};

const findings = (view: Overview): Finding[] => {
  const { results, failedButtons, untestedNames } = view;
  const approved = BUTTONS.filter(
    (b) => results.buttons[b].verdict === "approved"
  );
  const all: (Finding | null)[] = [
    ...failedButtons.map((b) => describeButton(b, results.buttons[b])),
    filmFinding(view),
    stickFinding(view, "left"),
    stickFinding(view, "right"),
    triggerFinding(view, "l2"),
    triggerFinding(view, "r2"),
    touchpadFinding(view),
    approved.length > 0
      ? {
          severity: "ok",
          text:
            approved.length === BUTTONS.length
              ? `Todos os ${BUTTONS.length} botões responderam a todos os pedidos, sem repique.`
              : `${count(approved.length, "botão respondeu", "botões responderam")} a todos os pedidos, sem repique.`,
        }
      : null,
    untestedNames.length > 0
      ? {
          severity: "attention",
          text: `Sem teste: ${list.format(untestedNames)}.`,
        }
      : null,
  ];
  const order = { fault: 0, attention: 1, ok: 2 };
  return all
    .filter((finding) => finding !== null)
    .sort((a, b) => order[a.severity] - order[b.severity]);
};

const nextSteps = (view: Overview): string[] => {
  const { failedButtons, failedSticks, failedTriggers, failedNames, results } =
    view;
  const steps: string[] = [];
  const film = FILM.filter((b) => failedButtons.includes(b));

  if (failedNames.length > 0) {
    steps.push(
      "Refaça só o teste do que falhou, para descartar um pedido perdido."
    );
  }
  if (failedButtons.includes("ps")) {
    steps.push(
      "O cabo USB não contorna esta falha no PS4: o console também espera o Botão PS para aceitar o controle. No computador, o controle funciona normalmente pelo cabo."
    );
  }
  if (film.length > 0 || failedTriggers.length > 0) {
    const where =
      film.length === 1
        ? `o contato de borracha e a película embaixo de ${BUTTON_LABELS[film[0]]}`
        : "os contatos de borracha, a película condutiva e o encaixe dela na placa";
    steps.push(
      `Abra o controle com a bateria desconectada e inspecione ${where}. Limpe com álcool isopropílico e deixe secar.`,
      "Se a limpeza não resolver, troque a película condutiva. Confira antes o código da placa (JDM-…), porque a película muda entre versões."
    );
  }
  const modules = (["left", "right"] as const).filter(
    (id) =>
      failedSticks.includes(id) || failedButtons.includes(STICK_CLICKS[id])
  );
  if (modules.length > 0) {
    steps.push(
      `${list.format(modules.map((id) => STICK_NAMES[id]))}: limpe em volta da base. Se continuar, o reparo é trocar o módulo, que é soldado na placa.`
    );
  }
  if (failedButtons.includes("touchpad") || isFault(results.touchpad.verdict)) {
    steps.push(
      "Limpe a superfície do touchpad e, com o controle aberto, confira o encaixe do cabo dele na placa."
    );
  }
  if (view.untestedNames.length > 0) {
    steps.push("Teste o que ficou de fora para fechar o laudo.");
  }
  if (steps.length === 0) {
    steps.push(
      "Nada a consertar. Guarde este laudo para comparar com os próximos."
    );
  }
  return steps;
};

/** "2026-12-28-181530", no fuso de quem faz o teste. */
const reportId = (date: Date): string => {
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-");
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()];
  return `${day}-${time.map(pad).join("")}`;
};

export const buildReport = (
  session: Session,
  info: ControllerInfo,
  createdAt: Date
): Report => {
  const view = overview(session.results);
  return {
    schema: 1,
    id: reportId(createdAt),
    createdAt: createdAt.toISOString(),
    controller: info,
    results: session.results,
    opinion: {
      headline: headline(view),
      findings: findings(view),
      nextSteps: nextSteps(view),
    },
  };
};
