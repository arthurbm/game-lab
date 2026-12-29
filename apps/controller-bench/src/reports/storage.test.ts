/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { StorageApi } from "@tanstack/react-db";
import { Effect } from "effect";

import type { Report } from "@/diagnosis/contract";

import { exportText, importFiles } from "./files";
import { goodReport } from "./fixtures";
import { parseReport } from "./schema";
import { STORAGE_KEY, createReportStore } from "./storage";

const memory = (saved: Record<string, string> = {}) => {
  const data = new Map(Object.entries(saved));
  const storage: StorageApi = {
    getItem: (key) => data.get(key) ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
  return { data, storage, store: createReportStore(() => storage) };
};

const reasonOf = <T>(
  effect: Effect.Effect<T, { reason: string }>
): Promise<string | null> =>
  Effect.runPromise(
    Effect.match(effect, {
      onFailure: ({ reason }) => reason,
      onSuccess: () => null,
    })
  );

/** The shape the Linux bench wrote on 2026-12-28. */
const firstFormat = () => {
  const { controller, createdAt, id, results } = goodReport();
  return {
    controller: {
      battery: controller.battery,
      connection: controller.connection,
      firmwareVersion: "0xa007",
      hardwareVersion: controller.hardwareVersion,
      name: controller.name,
    },
    createdAt,
    id,
    opinion: {
      findings: [{ severity: "ok", text: "Tudo certo." }],
      headline: "Controle aprovado em todas as entradas.",
      nextSteps: ["Nada a consertar."],
    },
    results,
    schema: 1,
  };
};

describe("format", () => {
  test("a report survives export and parsing", async () => {
    const report = goodReport();
    const parsed = Effect.runSync(parseReport(JSON.parse(exportText(report))));
    expect(parsed).toEqual(report);
    expect(await reasonOf(parseReport(parsed))).toBeNull();
  });

  test("the first format loses the opinion and gains model and source", () => {
    const parsed = Effect.runSync(parseReport(firstFormat()));
    expect(parsed).not.toHaveProperty("opinion");
    expect(parsed).toMatchObject({
      controller: {
        firmwareVersion: "0xa007",
        model: "dualshock4",
        source: "linux",
      },
      id: goodReport().id,
      schema: 2,
    });
    expect(parsed.results).toEqual(goodReport().results);
  });

  test("refuses anything that is not a report", async () => {
    const good = goodReport();
    const { ps: _ps, ...missingButton } = good.results.buttons;
    const bad: unknown[] = [
      null,
      [],
      { schema: 1 },
      { ...good, schema: 3 },
      { ...good, createdAt: "yesterday" },
      { ...good, results: { ...good.results, buttons: missingButton } },
      { ...good, controller: { ...good.controller, model: "toaster" } },
      { ...good, controller: { ...good.controller, name: "x".repeat(2001) } },
      ...[
        "../secret",
        "2026-12-28-181530/../../x",
        "2026-12-28-181530\n",
        "2026-12-28-181530.json",
        "",
        null,
      ].map((id) => ({ ...good, id })),
    ];
    const reasons = await Promise.all(
      bad.map((input) => reasonOf(parseReport(input)))
    );
    expect(reasons).toEqual(bad.map(() => "invalid"));
  });

  test("a date with an offset is stored as UTC", () => {
    const createdAt = "2026-12-28T18:15:30-03:00";
    const parsed = Effect.runSync(parseReport({ ...goodReport(), createdAt }));
    expect(parsed.createdAt).toBe("2026-12-28T21:15:30.000Z");
  });
});

describe("history", () => {
  test("saves, reopens and removes", async () => {
    const { data, storage, store } = memory();
    const report = goodReport();
    await Effect.runPromise(store.save(report));
    await Effect.runPromise(store.save(report));
    expect(JSON.parse(data.get(STORAGE_KEY) ?? "{}")).toHaveProperty(
      `s:${report.id}`
    );
    const reopened = createReportStore(() => storage);
    expect(reopened.collection.size).toBe(1);
    await Effect.runPromise(reopened.remove(report.id));
    expect(data.get(STORAGE_KEY)).toBe("{}");
  });

  test("the controller's address never reaches the storage", async () => {
    const base = goodReport();
    const leaky = {
      ...base,
      controller: {
        ...base.controller,
        name: "Controller A1:B2:C3:D4:E5:F6",
        uniq: "a1b2c3d4e5f6",
      },
      serial: "a1:b2:c3:d4:e5:f6",
    };
    const { data, store } = memory();
    await Effect.runPromise(store.save(leaky));
    expect(data.get(STORAGE_KEY)).not.toMatch(/a1:?b2:?c3/iu);
    expect(data.get(STORAGE_KEY)).toContain("[removed]");
  });

  test("a different report with the same id is refused", async () => {
    const { store } = memory();
    await Effect.runPromise(store.save(goodReport()));
    const other = goodReport();
    other.results.touchpad.coverage = 0.95;
    expect(await reasonOf(store.save(other))).toBe("conflict");
  });

  test("a simulated report is not saved, not even through a file", async () => {
    const { data, store } = memory();
    const simulated = goodReport(0, { source: "simulator" });
    expect(await reasonOf(store.save(simulated))).toBe("simulated");
    const summary = await Effect.runPromise(
      store.importText(exportText(simulated))
    );
    expect(summary).toEqual({ added: 0, known: 0, rejected: ["simulated"] });
    expect(data.size).toBe(0);
  });

  test("a full storage says so and keeps the page honest", async () => {
    const { storage } = memory();
    const store = createReportStore(() => ({
      ...storage,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    }));
    expect(await reasonOf(store.save(goodReport()))).toBe("full");
    expect(store.collection.size).toBe(0);
  });

  test("a blocked or unreadable storage is reported and left alone", async () => {
    const blocked = createReportStore(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(blocked.problem).toBe("blocked");
    expect(await reasonOf(blocked.save(goodReport()))).toBe("blocked");

    const { data, store } = memory({ [STORAGE_KEY]: "{oops" });
    expect(store.problem).toBe("corrupted");
    expect(await reasonOf(store.save(goodReport()))).toBe("corrupted");
    expect(data.get(STORAGE_KEY)).toBe("{oops");
  });
});

test("each file reports its own result", async () => {
  const { store } = memory();
  const file = (name: string, content: Report[] | string | object) =>
    new File(
      [typeof content === "string" ? content : JSON.stringify(content)],
      name
    );
  const outcomes = await Effect.runPromise(
    importFiles(store, [
      file("old.json", firstFormat()),
      file("all.json", [goodReport(1), goodReport(2), goodReport(1), {}]),
      file("photo.json", "not json"),
      file("again.json", goodReport(2)),
    ])
  );
  expect(outcomes).toEqual([
    { file: "old.json", summary: { added: 1, known: 0, rejected: [] } },
    {
      file: "all.json",
      summary: { added: 2, known: 1, rejected: ["invalid"] },
    },
    { file: "photo.json", problem: "not-json" },
    { file: "again.json", summary: { added: 0, known: 1, rejected: [] } },
  ]);
  expect(store.collection.size).toBe(3);
});
