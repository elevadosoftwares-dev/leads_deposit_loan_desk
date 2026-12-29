import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { signIn, signUp } from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — DepositDesk" },
      { name: "description", content: "Sign in to DepositDesk to manage your deposit register." },
      { property: "og:title", content: "Sign in — DepositDesk" },
      {
        property: "og:description",
        content: "Sign in to DepositDesk to manage your deposit register.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") await signIn({ data: { email, password } });
      else await signUp({ data: { email, password, fullName: name } });
      queryClient.clear();
      await navigate({ to: "/deposits" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground md:flex">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-sidebar-primary text-xl font-bold text-sidebar-primary-foreground">
            D
          </div>
          <span className="text-xl font-bold text-sidebar-accent-foreground">DepositDesk</span>
        </div>
        <div>
          <h1 className="text-4xl font-bold leading-tight text-sidebar-accent-foreground">
            Every deposit,
            <br />
            accounted for.
          </h1>
          <p className="mt-4 text-lg">Track. Remind. Recover.</p>
        </div>
        <p className="text-xs">Deposit register for finance teams</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <form onSubmit={submit} className="space-y-4">
            <h2 className="text-2xl font-bold">{mode === "up" ? "Create account" : "Sign in"}</h2>
            <p className="text-sm text-muted-foreground">
              {mode === "in"
                ? "Welcome back to DepositDesk."
                : "The first account becomes the admin. Later accounts need an admin's approval."}
            </p>
            {mode === "up" && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={mode === "up" ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Please wait…" : mode === "up" ? "Create account" : "Sign in"}
            </Button>
            <button
              type="button"
              className="w-full text-sm text-primary"
              onClick={() => setMode(mode === "in" ? "up" : "in")}
            >
              {mode === "in" ? "No account? Create one" : "Have an account? Sign in"}
            </button>
            {mode === "in" && (
              <p className="text-center text-xs text-muted-foreground">
                Forgot your password? Ask an admin to set a new one on the Users page.
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
