import { createStreamResponse } from "@lab/controller/server/stream-response";
import { createFileRoute } from "@tanstack/react-router";

/** O caminho é o STREAM_PATH de src/controller/contract.ts. */
export const Route = createFileRoute("/api/controller/stream")({
  server: {
    handlers: {
      GET: ({ request }) => createStreamResponse(request),
    },
  },
});
