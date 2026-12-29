import type { StreamEvent } from "../contract";
import type { hub as controllerHub } from "./hub";
import { isLocalRequest } from "./local-request";

const PING_MS = 10_000;
const RETRY_MS = 1000;
/** About one second of frames in the queue of a slow page. */
const QUEUE_LIMIT = 64;

/** One page's stream: writes events until either side closes it. */
class PageStream {
  private readonly controller: ReadableStreamDefaultController<Uint8Array>;
  private readonly encoder = new TextEncoder();
  private readonly ping: ReturnType<typeof setInterval>;
  private readonly unsubscribe: () => void;
  private open = true;
  /** Arrival times from frames that a slow page did not get. */
  private missed: number[] = [];

  constructor(
    controller: ReadableStreamDefaultController<Uint8Array>,
    hub: typeof controllerHub
  ) {
    this.controller = controller;
    this.write(`retry: ${RETRY_MS}\n\n`);
    this.ping = setInterval(() => this.write(": ping\n\n"), PING_MS);
    this.unsubscribe = hub.subscribe({
      close: () => this.close(),
      send: (event) => this.send(event),
    });
  }

  /** The page is gone: stop writing, there is nothing left to close. */
  release() {
    if (this.open) {
      this.open = false;
      clearInterval(this.ping);
      this.unsubscribe();
    }
  }

  close() {
    if (this.open) {
      this.release();
      this.controller.close();
    }
  }

  private send(event: StreamEvent) {
    if (event.type !== "frame") {
      this.missed = [];
      this.write(`data: ${JSON.stringify(event)}\n\n`);
      return;
    }
    // A slow page loses frames, never connection notices. Presses are not lost,
    // because `presses` is cumulative, and `samples` wait for the next frame.
    const samples = [...this.missed, ...event.frame.samples];
    if ((this.controller.desiredSize ?? 0) <= 0) {
      this.missed = samples;
      return;
    }
    this.missed = [];
    const complete = { ...event, frame: { ...event.frame, samples } };
    this.write(`data: ${JSON.stringify(complete)}\n\n`);
  }

  private write(text: string) {
    if (this.open) {
      this.controller.enqueue(this.encoder.encode(text));
    }
  }
}

/**
 * Local development only. The hub is imported inside the check so that the
 * public build leaves it, and the Linux reader behind it, out.
 */
export const createStreamResponse = async (
  request: Request
): Promise<Response> => {
  if (!import.meta.env.DEV) {
    return new Response(null, { status: 404 });
  }
  if (!isLocalRequest(request)) {
    return new Response("Only this machine has access.", { status: 403 });
  }

  const { hub } = await import("./hub");
  let page: PageStream | null = null;
  const body = new ReadableStream<Uint8Array>(
    {
      cancel: () => page?.release(),
      start(controller) {
        const opened = new PageStream(controller, hub);
        page = opened;
        if (request.signal.aborted) {
          opened.close();
        } else {
          const close = () => opened.close();
          request.signal.addEventListener("abort", close, { once: true });
        }
      },
    },
    new CountQueuingStrategy({ highWaterMark: QUEUE_LIMIT })
  );

  return new Response(body, {
    headers: {
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream; charset=utf-8",
    },
  });
};
