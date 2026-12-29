import { createFileRoute } from "@tanstack/react-router"

import { createStreamResponse } from "@lab/controller/server/stream-response"

/** O caminho é o STREAM_PATH de src/controller/contract.ts. */
export const Route = createFileRoute("/api/controller/stream")({
  server: {
    handlers: {
      GET: ({ request }) => createStreamResponse(request),
    },
  },
})
