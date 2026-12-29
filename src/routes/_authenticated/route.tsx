import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { meQuery } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.fetchQuery({ ...meQuery, staleTime: 30_000 });
    if (!me) throw redirect({ to: "/auth" });
    if (!me.hasAccess) throw redirect({ to: "/pending" });
  },
  component: () => <Outlet />,
});
