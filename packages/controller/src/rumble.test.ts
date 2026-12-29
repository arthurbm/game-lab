/// <reference types="bun" />
import { expect, test } from "bun:test";

import { Effect } from "effect";

import { MAX_RUMBLE_MS, rumbleOnce } from "./rumble";

const fakeRumbler = () => {
  const calls: string[] = [];
  return {
    calls,
    rumbler: {
      start: ({ strong, weak }: { strong: number; weak: number }, ms: number) =>
        Promise.resolve(calls.push(`${strong}/${weak} for ${ms}`)),
      stop: () => Promise.resolve(calls.push("stop")),
    },
  };
};

test("limits strength and duration, and always stops", async () => {
  const { calls, rumbler } = fakeRumbler();
  const request = { durationMs: 60_000, strong: 5, weak: -1 };
  const start = performance.now();
  await Effect.runPromise(rumbleOnce(rumbler, request));
  expect(performance.now() - start).toBeLessThan(MAX_RUMBLE_MS * 5);
  expect(calls).toEqual(["1/0 for 1000", "stop"]);
});

test("stops when interrupted halfway", async () => {
  const { calls, rumbler } = fakeRumbler();
  const request = { durationMs: 1000, strong: 1, weak: 1 };
  await Effect.runPromise(
    rumbleOnce(rumbler, request).pipe(Effect.timeoutOption(10))
  );
  expect(calls).toEqual(["1/1 for 1000", "stop"]);
});

test("a failure ends it at once, still stopping", async () => {
  const { calls, rumbler } = fakeRumbler();
  const broken = {
    ...rumbler,
    start: () => Promise.reject(new Error("closed")),
  };
  const request = { durationMs: 1000, strong: 1, weak: 1 };
  const start = performance.now();
  const exit = await Effect.runPromiseExit(rumbleOnce(broken, request));
  expect(exit._tag).toBe("Failure");
  expect(performance.now() - start).toBeLessThan(request.durationMs);
  expect(calls).toEqual(["stop"]);
});
