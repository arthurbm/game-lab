/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { BUTTONS, FULL_DUALSHOCK4, emptyFrame } from "@lab/controller/contract";
import type {
  ButtonId,
  ControllerFrame,
  ControllerInfo,
} from "@lab/controller/contract";
import { SIMULATED_FAULTS } from "@lab/controller/sources/faults";
import { simulatedFrame } from "@lab/controller/sources/simulator";

import type { Session, Step } from "./contract";
import { DEFAULT_STEPS, engine } from "./engine";

const TICK = 16;
const INFO: ControllerInfo = {
  model: "dualshock4",
  source: "simulator",
  capabilities: FULL_DUALSHOCK4,
  name: "Teste",
  hardwareVersion: null,
  firmwareVersion: null,
  connection: "usb",
  battery: null,
};
const ps: Step = { kind: "button", button: "ps" };

/** Controle de mentira: guarda o estado e avança o relógio. */
class Bench {
  session: Session;
  frame: ControllerFrame = { ...emptyFrame(), t: 1000 };

  constructor(steps?: Step[]) {
    this.session = engine.createSession(steps);
    this.push({}, 0);
  }

  push(change: Partial<ControllerFrame>, dt = TICK) {
    this.frame = { ...this.frame, ...change, t: this.frame.t + dt };
    this.session = engine.advance(this.session, this.frame);
    return this;
  }

  wait(ms: number) {
    for (let t = 0; t < ms; t += TICK) {
      this.push({});
    }
    return this;
  }

  set(button: ButtonId, down: boolean, presses = down ? 1 : 0, dt = TICK) {
    const { frame } = this;
    return this.push(
      {
        buttons: { ...frame.buttons, [button]: down },
        presses: {
          ...frame.presses,
          [button]: frame.presses[button] + presses,
        },
      },
      dt
    );
  }

  tap(button: ButtonId) {
    return this.set(button, true).wait(100).set(button, false).wait(250);
  }

  stick(x: number, y: number) {
    return this.push({ sticks: { ...this.frame.sticks, left: { x, y } } });
  }

  circle(radius: number, laps = 2.2) {
    for (let i = 0; i <= laps * 60; i += 1) {
      const angle = (i / 60) * 2 * Math.PI;
      this.stick(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    return this;
  }

  get button() {
    return this.session.results.buttons;
  }
}

describe("botões", () => {
  test("3 de 3 é aprovado", () => {
    const bench = new Bench([ps]).wait(200);
    expect(bench.session.pulse).toMatchObject({ index: 0, total: 3 });
    expect(bench.session.waitingRelease).toBe(false);
    bench.tap("ps").tap("ps");
    expect(bench.session.pulse?.index).toBe(2);
    expect(bench.session.stepProgress).toBeCloseTo(2 / 3);
    bench.tap("ps");
    expect(bench.session.phase).toBe("done");
    expect(bench.button.ps).toEqual({
      verdict: "approved",
      asked: 3,
      answered: 3,
      bounces: 0,
      stuck: false,
    });
  });

  test("botão morto avança sozinho em cerca de 15 s", () => {
    const bench = new Bench([ps]).wait(14_000);
    expect(bench.session.phase).toBe("running");
    bench.wait(2500);
    expect(bench.session.phase).toBe("done");
    expect(bench.button.ps).toMatchObject({ verdict: "no-response", asked: 3 });
  });

  test("1 de 3 é intermitente", () => {
    const bench = new Bench([ps]).wait(200).tap("ps").wait(11_000);
    expect(bench.button.ps).toMatchObject({
      verdict: "intermittent",
      answered: 1,
    });
  });

  test("outro botão não responde ao pedido", () => {
    const bench = new Bench([ps]).wait(200);
    for (let i = 0; i < 40; i += 1) {
      bench.tap("cross");
    }
    bench.wait(3000);
    expect(bench.button.ps.verdict).toBe("no-response");
    expect(bench.button.cross.verdict).toBe("untested");
  });

  test("toque mais curto que um quadro conta pela contagem", () => {
    const bench = new Bench([ps]).wait(200);
    for (let i = 0; i < 3; i += 1) {
      bench.set("ps", false, 1).wait(250);
    }
    expect(bench.button.ps.verdict).toBe("approved");
  });

  test("repique ao soltar é contado e não responde ao pedido seguinte", () => {
    const bench = new Bench([ps]).wait(200);
    bench.set("ps", true).wait(100).set("ps", false).set("ps", true);
    bench.set("ps", false);
    expect(bench.session.waitingRelease).toBe(true);
    expect(bench.session.pulse?.index).toBe(1);
    bench.wait(250).tap("ps").tap("ps");
    expect(bench.button.ps).toMatchObject({
      verdict: "intermittent",
      answered: 3,
      bounces: 1,
    });
  });

  test("repique dentro de um quadro só aparece na contagem", () => {
    const bench = new Bench([ps]).wait(200);
    bench.set("ps", true, 2).wait(100).set("ps", false).wait(250);
    bench.tap("ps").tap("ps");
    expect(bench.button.ps).toMatchObject({ answered: 3, bounces: 1 });
  });

  test("dois toques rápidos de dedo não são repique", () => {
    const bench = new Bench([ps]).wait(200);
    bench.set("ps", true).wait(60).set("ps", false).wait(80);
    bench.set("ps", true).wait(60).set("ps", false).wait(250);
    bench.tap("ps").tap("ps");
    expect(bench.button.ps.verdict).toBe("approved");
  });

  test("L2 oscilando no limiar não é repique", () => {
    const bench = new Bench([{ kind: "button", button: "l2" }]).wait(200);
    for (let i = 0; i < 3; i += 1) {
      bench.set("l2", true, 2).wait(100).set("l2", false).wait(250);
    }
    expect(bench.button.l2.verdict).toBe("approved");
  });

  test("botão pedido que não solta não prende o teste", () => {
    const bench = new Bench([ps]).wait(200).set("ps", true).wait(16_000);
    expect(bench.session.phase).toBe("done");
    expect(bench.button.ps).toMatchObject({
      verdict: "intermittent",
      answered: 1,
      stuck: true,
    });
  });

  test("outro botão preso atrasa uma vez, e só", () => {
    const bench = new Bench([ps]).set("cross", true).wait(5200);
    bench.tap("ps").tap("ps").tap("ps");
    expect(bench.button.ps.verdict).toBe("approved");
  });
});

describe("repouso", () => {
  test("mede centro, tremor e botão preso em 3 s", () => {
    const bench = new Bench([{ kind: "rest" }]);
    bench.set("circle", true, 0);
    for (let i = 0; i < 190; i += 1) {
      bench.stick(i % 2 ? 0.2 : 0.1, 0);
    }
    expect(bench.session.phase).toBe("done");
    expect(bench.button.circle.stuck).toBe(true);
    expect(bench.button.cross.stuck).toBe(false);
    const { rest } = bench.session.results.sticks.left;
    expect(rest.x).toBeCloseTo(0.15, 1);
    expect(rest.noise).toBeCloseTo(0.1, 2);
  });

  test("tocar no controle recomeça a medição", () => {
    const bench = new Bench([{ kind: "rest" }]).wait(2000).tap("cross");
    expect(bench.session.stepProgress).toBeLessThan(0.2);
    bench.wait(3000);
    expect(bench.session.phase).toBe("done");
    expect(bench.button.cross.stuck).toBe(false);
  });

  test("botão que dispara sozinho não prende o teste", () => {
    const bench = new Bench([{ kind: "rest" }]);
    for (let i = 0; i < 40; i += 1) {
      bench.tap("cross");
    }
    expect(bench.session.phase).toBe("done");
  });
});

describe("gatilhos, analógicos e touchpad", () => {
  const trigger = (peak: number, rest = 0) => {
    const bench = new Bench([{ kind: "trigger", trigger: "l2" }]);
    for (const l2 of [0, peak / 2, peak, peak / 2, rest]) {
      bench.push({ triggers: { l2, r2: 0 } });
    }
    return bench.wait(15_500).session.results.triggers.l2;
  };

  test("gatilho", () => {
    expect(trigger(1)).toEqual({ verdict: "approved", rest: 0, max: 1 });
    expect(trigger(0.7).verdict).toBe("out-of-spec");
    expect(trigger(1, 0.2)).toMatchObject({
      verdict: "out-of-spec",
      rest: 0.2,
    });
    expect(trigger(0).verdict).toBe("no-response");
  });

  const left: Step[] = [{ kind: "stick", stick: "left" }];

  test("duas voltas completas aprovam sem esperar o prazo", () => {
    const { session } = new Bench(left).circle(1);
    expect(session.phase).toBe("done");
    expect(session.results.sticks.left.verdict).toBe("approved");
  });

  test("curso curto, meio círculo e analógico morto", () => {
    const verdict = (bench: Bench) =>
      bench.wait(20_500).session.results.sticks.left.verdict;
    expect(verdict(new Bench(left).circle(0.88))).toBe("out-of-spec");
    expect(verdict(new Bench(left).circle(1, 0.5))).toBe("out-of-spec");
    expect(verdict(new Bench(left))).toBe("no-response");
    // Parado fora do centro também não é resposta.
    expect(verdict(new Bench(left).stick(0.3, 0))).toBe("no-response");
  });

  test("centro deslocado reprova mesmo com círculo perfeito", () => {
    const bench = new Bench([{ kind: "rest" }, ...left]);
    for (let i = 0; i < 190; i += 1) {
      bench.stick(0.2, 0);
    }
    bench.circle(1);
    expect(bench.session.results.sticks.left.verdict).toBe("out-of-spec");
  });

  const swipe = (rows: number, newContactAt?: number) => {
    const bench = new Bench([{ kind: "touchpad" }]);
    for (let row = 0; row < rows; row += 1) {
      for (const x of [0, 0.3, 0.7, 1]) {
        bench.push({
          touches: [
            {
              id:
                row * 2 +
                (newContactAt !== undefined && x > newContactAt ? 1 : 0),
              x,
              y: (row + 0.5) / 6,
            },
          ],
        });
      }
    }
    return bench.push({ touches: [] }).wait(30_500).session.results.touchpad;
  };

  test("touchpad: varrido, pela metade, com faixa morta e sem toque", () => {
    expect(swipe(6).verdict).toBe("approved");
    expect(swipe(3)).toEqual({ verdict: "out-of-spec", coverage: 0.5 });
    // O contato cai entre 0,3 e 0,7: a interpolação não encobre a faixa.
    expect(swipe(6, 0.5).verdict).toBe("out-of-spec");
    expect(swipe(0)).toEqual({ verdict: "no-response", coverage: 0 });
  });
});

describe("sessão", () => {
  test("sem nenhuma entrada, o teste padrão chega ao fim", () => {
    const bench = new Bench().wait(6 * 60_000);
    expect(bench.session.phase).toBe("done");
    expect(bench.session.index).toBe(DEFAULT_STEPS.length);
  });

  test("pausa congela, e retomar dá o prazo inteiro de novo", () => {
    const bench = new Bench([ps]).wait(4000);
    bench.session = engine.pause(bench.session);
    const paused = bench.session;
    bench.wait(20_000);
    expect(bench.session).toBe(paused);
    bench.session = engine.resume(paused);
    bench.wait(200);
    expect(bench.session.pulse?.index).toBe(0);
    expect(bench.session.pulse?.timeLeft).toBeGreaterThan(0.9);
  });

  test("reconexão não inventa descidas nem gasta o prazo", () => {
    const bench = new Bench([ps]).wait(4000);
    bench.push(emptyFrame(), -bench.frame.t);
    const presses = { ...emptyFrame().presses, ps: 9 };
    bench.push({ presses }, 60_000).wait(200);
    expect(bench.session.pulse).toMatchObject({ index: 0 });
    expect(bench.session.pulse?.timeLeft).toBeGreaterThan(0.9);
  });

  test("pular deixa sem teste", () => {
    const bench = new Bench([ps, { kind: "touchpad" }]).wait(200).tap("ps");
    bench.session = engine.skip(bench.session);
    expect(bench.session.index).toBe(1);
    expect(bench.button.ps.verdict).toBe("untested");
    bench.session = engine.skip(bench.session);
    expect(bench.session.phase).toBe("done");
    expect(engine.skip(bench.session)).toBe(bench.session);
  });

  test("refazer troca só o que foi pedido", () => {
    const bench = new Bench([ps, { kind: "button", button: "cross" }]);
    bench.wait(16_000).tap("cross").tap("cross").tap("cross");
    const before = bench.session.results;
    bench.session = engine.retest(bench.session, [ps]);
    expect(bench.session.phase).toBe("running");
    expect(bench.button.ps.verdict).toBe("untested");
    bench.wait(200).tap("ps").tap("ps").tap("ps");
    expect(bench.button.ps.verdict).toBe("approved");
    expect(bench.button.cross).toEqual(before.buttons.cross);
    expect(before.buttons.ps.verdict).toBe("no-response");
  });

  for (const mode of SIMULATED_FAULTS) {
    test(`o simulador (${mode}) completa o teste guiado`, () => {
      let session = engine.createSession();
      // Começa no meio de um ciclo, como quem abre a página a qualquer hora.
      for (
        let t = 2500;
        session.phase !== "done" && t < 600_000;
        t += 1000 / 60
      ) {
        session = engine.advance(session, { ...simulatedFrame(t, mode), t });
      }
      expect(session.phase).toBe("done");
      const { headline } = engine.buildReport(
        session,
        INFO,
        new Date()
      ).opinion;
      if (mode === "none") {
        expect(headline).toBe("Controle aprovado em todas as entradas.");
      } else if (mode === "dead-ps-button") {
        expect(headline).toBe(
          "Falha isolada: Botão PS. Todo o resto foi aprovado."
        );
      }
      const { buttons, sticks, triggers } = session.results;
      const faulty = {
        "bouncing-button": buttons.cross.verdict,
        "dead-ps-button": buttons.ps.verdict,
        "stick-drift": sticks.left.verdict,
        "sticky-trigger": triggers.r2.verdict,
      };
      for (const [fault, verdict] of Object.entries(faulty)) {
        expect(verdict === "approved").toBe(fault !== mode);
      }
    });
  }
});

describe("laudo", () => {
  const reportWith = (dead: ButtonId[]) => {
    const session = engine.createSession([]);
    const { results } = session;
    for (const button of BUTTONS) {
      results.buttons[button] = {
        verdict: dead.includes(button) ? "no-response" : "approved",
        asked: 3,
        answered: dead.includes(button) ? 0 : 3,
        bounces: 0,
        stuck: false,
      };
    }
    results.touchpad = { verdict: "approved", coverage: 0.9 };
    for (const id of ["l2", "r2"] as const) {
      results.triggers[id] = { verdict: "approved", rest: 0, max: 1 };
    }
    for (const id of ["left", "right"] as const) {
      results.sticks[id].verdict = "approved";
    }
    return engine.buildReport(
      session,
      INFO,
      new Date(2026, 11, 28, 18, 15, 30)
    );
  };
  const words = (dead: ButtonId[]) =>
    reportWith(dead)
      .opinion.findings.map((finding) => finding.text)
      .join("\n");

  test("id vem da data local", () => {
    expect(reportWith([]).id).toBe("2026-12-28-181530");
  });

  test("só o PS falha: isolado, contato ou película", () => {
    const { opinion } = reportWith(["ps"]);
    expect(opinion.headline).toContain("Falha isolada: Botão PS");
    expect(opinion.findings[0]).toMatchObject({ severity: "fault" });
    expect(words(["ps"])).toMatch(/isolada em Botão PS.*contato.*película/);
    expect(opinion.nextSteps.join(",")).toContain("álcool isopropílico");
  });

  test("várias falhas procuram a causa comum", () => {
    expect(words(["dpadUp", "dpadLeft", "l1"])).toContain("lado esquerdo");
    expect(words(["cross", "r1"])).toContain("lado direito");
    expect(words(["cross", "dpadUp"])).toContain("mesma película");
    expect(words(BUTTONS.filter((b) => !["l3", "r3"].includes(b)))).toContain(
      "mal encaixada"
    );
    // L3 e R3 não passam pela película.
    expect(words(["l3", "r3"])).not.toContain("película");
  });

  test("tudo certo não sugere conserto", () => {
    expect(reportWith([]).opinion.nextSteps).toHaveLength(1);
  });
});
