import { Link, useNavigate, useLocation } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { LogOut } from "lucide-react";
import { signOut as endSession } from "@/lib/auth.functions";
import { useAuth, initials } from "@/hooks/use-auth";
import { fmtDate } from "@/lib/deposits";
import { cn } from "@/lib/utils";
import { AiAssistance } from "@/components/ai-assistance";
import type { AssistanceInput } from "@/lib/ai-policy";

const nav = [
  { to: "/deposits", label: "Deposits", n: "01" },
  { to: "/loans", label: "Loan Tracker", n: "05" },
  { to: "/reminders", label: "Reminders", n: "02" },
  { to: "/exports", label: "Exports", n: "03", admin: true },
  { to: "/users", label: "Users & roles", n: "04", admin: true },
] as const;

export function AppShell({ crumb, children }: { crumb: string; children: ReactNode }) {
  const { me, isAdmin, isPending } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const segments = pathname.split("/").filter(Boolean);
  const area = (
    segments[0] === "loans" ||
    segments[0] === "reminders" ||
    segments[0] === "exports" ||
    segments[0] === "users"
      ? segments[0]
      : "deposits"
  ) as AssistanceInput["area"];
  const recordId = segments[1] && /^[0-9a-f-]{36}$/i.test(segments[1]) ? segments[1] : undefined;

  async function signOut() {
    await qc.cancelQueries();
    await endSession();
    qc.clear();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex items-center gap-3 px-6 py-6">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-sidebar-primary text-lg font-bold text-sidebar-primary-foreground">
            D
          </div>
          <span className="text-lg font-bold text-sidebar-accent-foreground">DepositDesk</span>
        </div>
        <p className="px-6 pt-4 text-xs font-semibold uppercase tracking-wider">Workspace</p>
        <nav className="mt-2 space-y-1 px-3">
          {nav
            .filter((i) => !isPending && (!("admin" in i) || isAdmin))
            .map((i) => (
              <Link
                key={i.to}
                to={i.to}
                className="flex items-center gap-4 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-sidebar-accent"
                activeProps={{
                  className: "bg-sidebar-accent font-semibold text-sidebar-accent-foreground",
                }}
              >
                <span className="text-xs font-semibold opacity-70">{i.n}</span>
                {i.label}
              </Link>
            ))}
        </nav>
        <div className="mt-auto p-4">
          <div className="rounded-xl bg-sidebar-accent p-4">
            <p className="font-bold text-sidebar-accent-foreground">
              Every deposit, accounted for.
            </p>
            <p className="mt-2 text-xs">Track. Remind. Recover.</p>
          </div>
          <div className="mt-4 flex items-center gap-3 border-t border-sidebar-border pt-4">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-sidebar-accent text-xs font-bold text-sidebar-accent-foreground">
              {me ? initials(me.name) : "…"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">
                {me?.name}
              </p>
              <p className="text-xs">
                {isAdmin ? "Admin" : isPending ? "Awaiting approval" : "Viewer"}
              </p>
            </div>
            <button
              onClick={signOut}
              aria-label="Sign out"
              className="rounded p-1.5 hover:bg-sidebar-accent"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-6 py-4 md:px-10">
          <p className="text-sm text-muted-foreground">Workspace / {crumb}</p>
          <div className="flex items-center gap-4">
            {!isPending && <AiAssistance key={pathname} area={area} recordId={recordId} />}
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {fmtDate(new Date())}
            </span>
            <div className="grid h-9 w-9 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">
              {me ? initials(me.name) : ""}
            </div>
            <button onClick={signOut} className="text-sm text-muted-foreground md:hidden">
              Sign out
            </button>
          </div>
        </header>
        <nav className="flex gap-2 overflow-x-auto border-b bg-card px-4 py-2 md:hidden">
          {nav
            .filter((i) => !isPending && (!("admin" in i) || isAdmin))
            .map((i) => (
              <Link
                key={i.to}
                to={i.to}
                className="rounded-md px-3 py-1.5 text-sm"
                activeProps={{ className: "bg-primary-soft font-semibold text-primary" }}
              >
                {i.label}
              </Link>
            ))}
        </nav>
        <main className="flex-1 px-4 py-8 md:px-10">{isPending ? <PendingNote /> : children}</main>
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const cls = {
    Active: "bg-primary-soft text-primary",
    "Due soon": "bg-warning-soft text-warning",
    Overdue: "bg-destructive-soft text-destructive",
    Returned: "bg-success-soft text-success",
  }[status];
  return (
    <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-bold", cls)}>
      {status}
    </span>
  );
}

function PendingNote() {
  return (
    <div className="mx-auto mt-10 max-w-lg rounded-xl border bg-card p-8 text-center shadow-card">
      <h1 className="text-2xl font-extrabold">Waiting for approval</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Your account has been created. An admin needs to approve it before you can see deposits and
        loans.
      </p>
    </div>
  );
}

export function ViewOnlyNote() {
  return (
    <p className="rounded-lg border border-dashed bg-muted px-4 py-3 text-sm text-muted-foreground">
      You have view-only access. Ask an admin to make changes.
    </p>
  );
}
