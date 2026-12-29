import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { meQuery } from "@/hooks/use-auth";

// Where accounts without a role land. AppShell shows the "waiting for approval" note.
export const Route = createFileRoute("/pending")({
  ssr: false,
  head: () => ({ meta: [{ title: "Waiting for approval — DepositDesk" }] }),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery(meQuery);
    if (!me) throw redirect({ to: "/auth" });
    if (me.hasAccess) throw redirect({ to: "/deposits" });
  },
  component: () => <AppShell crumb="Access">{null}</AppShell>,
});
