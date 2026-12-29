import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell, ViewOnlyNote } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import type { AccessLevel } from "@/lib/access";
import { fmtDate } from "@/lib/deposits";
import {
  listUsers,
  resetUserPassword,
  setUserAccess,
  type UserAccount,
} from "@/lib/users.functions";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({
    meta: [
      { title: "Users & roles — DepositDesk" },
      { name: "description", content: "Manage admin and viewer access to DepositDesk." },
      { property: "og:title", content: "Users & roles — DepositDesk" },
      { property: "og:description", content: "Manage admin and viewer access to DepositDesk." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: UsersPage,
});

function UsersPage() {
  const { isAdmin, me, isLoading } = useAuth();
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["users"],
    enabled: isAdmin,
    queryFn: () => listUsers(),
  });

  async function setLevel(userId: string, level: AccessLevel) {
    try {
      await setUserAccess({ data: { userId, level } });
      toast.success(
        level === "admin"
          ? "Now an admin"
          : level === "viewer"
            ? "Approved as viewer"
            : "Access removed",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change access");
    }
    qc.invalidateQueries({ queryKey: ["users"] });
  }

  if (isLoading) return <AppShell crumb="Users">{null}</AppShell>;
  if (!isAdmin)
    return (
      <AppShell crumb="Users">
        <ViewOnlyNote />
      </AppShell>
    );

  return (
    <AppShell crumb="Users & roles">
      <h1 className="text-3xl font-extrabold">Users & roles</h1>
      <p className="mt-1 text-muted-foreground">
        Admins can register, edit, delete, record returns and export. Viewers can only look. New
        accounts see nothing until you approve them.
      </p>
      <div className="mt-8 overflow-x-auto rounded-xl border bg-card shadow-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Joined</th>
              <th className="px-5 py-3">Role</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.map((u) => (
              <tr key={u.id} className="border-t">
                <td className="px-5 py-3 font-semibold">{u.full_name}</td>
                <td className="px-5 py-3">{u.email}</td>
                <td className="px-5 py-3">{fmtDate(u.created_at)}</td>
                <td className="px-5 py-3">
                  <span
                    className={
                      u.level === "admin"
                        ? "rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary"
                        : u.level === "pending"
                          ? "rounded-full bg-warning-soft px-3 py-1 text-xs font-bold text-warning"
                          : "rounded-full bg-muted px-3 py-1 text-xs font-bold text-muted-foreground"
                    }
                  >
                    {u.level === "admin"
                      ? "Admin"
                      : u.level === "pending"
                        ? "Awaiting approval"
                        : "Viewer"}
                  </span>
                </td>
                <td className="px-5 py-3 text-right">
                  <div className="flex justify-end gap-2">
                    <ResetPassword user={u} />
                    {u.id !== me?.id && (
                      <>
                        {u.level === "pending" && (
                          <Button size="sm" onClick={() => setLevel(u.id, "viewer")}>
                            Approve
                          </Button>
                        )}
                        {u.level === "viewer" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setLevel(u.id, "admin")}
                          >
                            Make admin
                          </Button>
                        )}
                        {u.level === "admin" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setLevel(u.id, "viewer")}
                          >
                            Make viewer
                          </Button>
                        )}
                        {u.level === "viewer" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setLevel(u.id, "pending")}
                          >
                            Remove access
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

function ResetPassword({ user }: { user: UserAccount }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await resetUserPassword({ data: { userId: user.id, password } });
      toast.success("Password changed");
      setOpen(false);
      setPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change password");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Set password
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogTitle>Set a new password</DialogTitle>
        <DialogDescription>
          {user.full_name} ({user.email}) will be signed out everywhere and must use this password.
        </DialogDescription>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Saving…" : "Set password"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
