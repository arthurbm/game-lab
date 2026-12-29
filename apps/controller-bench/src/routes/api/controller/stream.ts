import { createStreamResponse } from "@lab/controller/server/stream-response";
import { createFileRoute } from "@tanstack/react-router";

/** The path is STREAM_PATH, in @lab/controller/contract. */
export const Route = createFileRoute("/api/controller/stream")({
  server: {
    handlers: {
      GET: ({ request }) => createStreamResponse(request),
    },
  },
});
