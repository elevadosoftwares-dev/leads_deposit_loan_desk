import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AppShell, ViewOnlyNote } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { LoanForm } from "@/components/loan-form";
import { LoanError, LoanNotFound } from "@/components/loan-ui";
import { useAuth } from "@/hooks/use-auth";
import { loanQuery, loanHead } from "@/lib/loans";
export const Route = createFileRoute("/_authenticated/loans/$id_/edit")({
  head: () =>
    loanHead(
      "Edit loan",
      "Update loan terms and repayment accounts while retaining recorded payments.",
    ),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(loanQuery(params.id)),
  errorComponent: LoanError,
  notFoundComponent: LoanNotFound,
  component: EditLoan,
});
function EditLoan() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(loanQuery(id));
  const { isAdmin, isLoading } = useAuth();
  return (
    <AppShell crumb={`Loans / ${data.code} / Edit`}>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Edit loan</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {data.code} / {data.borrowing_entity} / {data.lending_bank}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/loans">Back to loans</Link>
        </Button>
      </div>
      {isLoading ? null : isAdmin ? <LoanForm existing={data} /> : <ViewOnlyNote />}
    </AppShell>
  );
}
