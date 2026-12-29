import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AppShell, ViewOnlyNote } from "@/components/app-shell";
import { DepositForm } from "@/components/deposit-form";
import { useAuth } from "@/hooks/use-auth";
import { depositQuery } from "@/lib/deposits";

export const Route = createFileRoute("/_authenticated/deposits/$id_/edit")({
  head: () => ({
    meta: [
      { title: "Edit deposit — DepositDesk" },
      { name: "description", content: "Update recipient, deposit amount and return details." },
      { property: "og:title", content: "Edit deposit — DepositDesk" },
      {
        property: "og:description",
        content: "Update recipient, deposit amount and return details.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(depositQuery(params.id)),
  component: EditDeposit,
});

function EditDeposit() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(depositQuery(id));
  const { isAdmin, isLoading } = useAuth();
  return (
    <AppShell crumb={`Deposits / ${data.code}`}>
      <h1 className="mb-8 text-3xl font-extrabold">Edit deposit</h1>
      {isLoading ? null : isAdmin ? <DepositForm existing={data} /> : <ViewOnlyNote />}
    </AppShell>
  );
}
