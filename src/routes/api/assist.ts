import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/assist")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleAssistance } = await import("@/server/assistance.server");
        return handleAssistance(request);
      },
    },
  },
});
