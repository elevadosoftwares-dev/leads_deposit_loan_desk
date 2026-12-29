import { createFileRoute } from "@tanstack/react-router";
import { AppShell, ViewOnlyNote } from "@/components/app-shell";
import { DepositForm } from "@/components/deposit-form";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/deposits/new")({
  head: () => ({
    meta: [
      { title: "Register deposit — DepositDesk" },
      { name: "description", content: "Register a deposit and its expected return date." },
      { property: "og:title", content: "Register deposit — DepositDesk" },
      { property: "og:description", content: "Register a deposit and its expected return date." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewDeposit,
});

function NewDeposit() {
  const { isAdmin, isLoading } = useAuth();
  return (
    <AppShell crumb="Deposits">
      <h1 className="text-3xl font-extrabold">Register deposit</h1>
      <p className="mt-1 mb-8 text-muted-foreground">
        Add a deposit and schedule its return reminder.
      </p>
      {isLoading ? null : isAdmin ? <DepositForm /> : <ViewOnlyNote />}
    </AppShell>
  );
}
