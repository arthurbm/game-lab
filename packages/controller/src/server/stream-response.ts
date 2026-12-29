import type { StreamEvent } from "../contract";
import { hub } from "./hub";
import { isLocalRequest } from "./local-request";

const PING_MS = 10_000;
const RETRY_MS = 1000;
/** Cerca de um segundo de quadros na fila de uma página lenta. */
const QUEUE_LIMIT = 64;

export const createStreamResponse = (request: Request): Response => {
  if (!isLocalRequest(request)) {
    return new Response("Acesso só pela própria máquina.", { status: 403 });
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const body = new ReadableStream<Uint8Array>(
    {
      start(controller) {
        let open = true;
        let unsubscribe = () => {};
        const write = (text: string) => {
          if (open) {
            controller.enqueue(encoder.encode(text));
          }
        };
        const ping = setInterval(() => write(": ping\n\n"), PING_MS);

        cleanup = () => {
          if (!open) {
            return;
          }
          open = false;
          clearInterval(ping);
          unsubscribe();
        };
        const close = () => {
          if (!open) {
            return;
          }
          cleanup();
          controller.close();
        };

        write(`retry: ${RETRY_MS}\n\n`);
        unsubscribe = hub.subscribe({
          send: (event: StreamEvent) => {
            // Página lenta perde quadros, nunca avisos de conexão. As descidas
            // não se perdem: `presses` é cumulativo.
            const full = (controller.desiredSize ?? 0) <= 0;
            if (event.type === "frame" && full) {
              return;
            }
            write(`data: ${JSON.stringify(event)}\n\n`);
          },
          close,
        });
        if (request.signal.aborted) {
          close();
        } else {
          request.signal.addEventListener("abort", close, { once: true });
        }
      },
      cancel: () => cleanup(),
    },
    new CountQueuingStrategy({ highWaterMark: QUEUE_LIMIT })
  );

  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
    },
  });
};
