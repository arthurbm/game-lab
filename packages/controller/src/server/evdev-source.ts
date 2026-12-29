/// <reference types="bun" />
/** The evdev worker as a ControllerSource, restarted when it crashes. */

import { fileURLToPath } from "node:url";

import { Data, Effect, Queue, Schedule, Stream } from "effect";

import type { StreamEvent } from "../contract";
import type { ControllerSource } from "../sources/source";

const WORKER_RESTART_MS = 1000;
const WORKER_STOP_TIMEOUT_MS = 2000;

/** Resolved at run time, because Vite does not bundle this file. */
const WORKER_PATH = fileURLToPath(new URL("evdev-worker.ts", import.meta.url));

class WorkerCrashed extends Data.TaggedError("WorkerCrashed") {}

/** The worker closes the nodes itself, which gives the touchpad back. */
const stopWorker = (worker: Worker) => {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker's postMessage has no target origin, only a window's does.
  worker.postMessage("stop");
  const force = setTimeout(() => worker.terminate(), WORKER_STOP_TIMEOUT_MS);
  worker.addEventListener("close", () => clearTimeout(force));
};

const readWorker = Stream.callback<StreamEvent, WorkerCrashed>(
  Effect.fnUntraced(function* read(queue) {
    let crashed = false;
    const worker = yield* Effect.acquireRelease(
      Effect.sync(() => new Worker(WORKER_PATH)),
      (running) =>
        Effect.sync(() => {
          if (crashed) {
            running.terminate();
          } else {
            stopWorker(running);
          }
        })
    );
    worker.addEventListener("message", (message: MessageEvent<StreamEvent>) => {
      Queue.offerUnsafe(queue, message.data);
    });
    worker.addEventListener("error", (event) => {
      event.preventDefault();
      crashed = true;
      console.error("[controller] reading failed, restarting:", event.message);
      Queue.offerUnsafe(queue, { reason: "not-found", type: "disconnected" });
      Effect.runFork(Queue.fail(queue, new WorkerCrashed()));
    });
  })
);

export const evdevSource: ControllerSource = {
  events: readWorker.pipe(
    Stream.retry(Schedule.spaced(WORKER_RESTART_MS)),
    Stream.orDie
  ),
  id: "linux",
};
