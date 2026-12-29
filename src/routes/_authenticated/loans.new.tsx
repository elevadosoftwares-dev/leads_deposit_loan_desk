import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell, ViewOnlyNote } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { LoanForm } from "@/components/loan-form";
import { useAuth } from "@/hooks/use-auth";
import { loanHead } from "@/lib/loans";
export const Route = createFileRoute("/_authenticated/loans/new")({
  head: () =>
    loanHead("Register a loan", "Register business borrowing and its monthly repayment schedule."),
  component: NewLoan,
});
function NewLoan() {
  const { isAdmin, isLoading } = useAuth();
  return (
    <AppShell crumb="Loans / New loan">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Register a loan</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Business borrowing and repayment details.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/loans">Back to loans</Link>
        </Button>
      </div>
      {isLoading ? null : isAdmin ? <LoanForm /> : <ViewOnlyNote />}
    </AppShell>
  );
}
