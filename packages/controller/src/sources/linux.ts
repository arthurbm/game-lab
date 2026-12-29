/**
 * The local evdev reader, streamed by the development server. It never runs in
 * the public build: the manager only includes it when `import.meta.env.DEV`.
 */

import { Data, Effect, Queue, Schedule, Stream } from "effect";

import { STREAM_PATH } from "../contract";
import type { StreamEvent } from "../contract";
import type { ControllerSource } from "./source";

const RETRY_MS = 1500;

class StreamRefused extends Data.TaggedError("StreamRefused") {}

const connect = (session: { answered: boolean }) =>
  Stream.callback<StreamEvent, StreamRefused>(
    Effect.fnUntraced(function* open(queue) {
      const source = yield* Effect.acquireRelease(
        Effect.sync(() => new EventSource(STREAM_PATH)),
        (opened) => Effect.sync(() => opened.close())
      );
      source.addEventListener("message", (message: MessageEvent<string>) => {
        session.answered = true;
        // Our own server, on this machine, typed by the same contract.
        Queue.offerUnsafe(queue, JSON.parse(message.data) as StreamEvent);
      });
      source.addEventListener("error", () => {
        // An endpoint that never answered is not a lost server: stay quiet and
        // let the other sources speak.
        if (session.answered) {
          Queue.offerUnsafe(queue, { reason: "server", type: "disconnected" });
        }
        // Dropped connection: EventSource retries by itself. Error response: it
        // gives up, and the new attempt is ours.
        if (source.readyState === EventSource.CLOSED) {
          Effect.runFork(Queue.fail(queue, new StreamRefused()));
        }
      });
    })
  );

export const createLinuxSource = (): ControllerSource => ({
  events: Stream.suspend(() => connect({ answered: false })).pipe(
    Stream.retry(Schedule.spaced(RETRY_MS)),
    Stream.orDie
  ),
  id: "linux",
});
