import { useEffect, useRef, useState } from "react";
import { BrainCircuit, Copy, LoaderCircle, Square, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { assistanceSchema, decodeAiEvents, type AssistanceInput } from "@/lib/ai-policy";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const prompts: Record<AssistanceInput["area"], string[]> = {
  deposits: [
    "Review outstanding deposits",
    "Prioritize follow-ups",
    "Explain returns and balances",
  ],
  loans: ["Review upcoming repayments", "Explain repayment history", "Check overdue instalments"],
  reminders: [
    "Draft a polite return reminder",
    "Draft a firm overdue follow-up",
    "Review reminder timing",
  ],
  exports: [
    "Prepare a reconciliation summary",
    "Suggest report filters and columns",
    "Check possible duplicate records",
  ],
  users: [
    "Review admin access",
    "Explain admin and viewer permissions",
    "Suggest a least-privilege checklist",
  ],
};
export function AiAssistance({
  area,
  recordId,
  draft,
  label = "AI assist",
}: {
  area: AssistanceInput["area"];
  recordId?: string | undefined;
  draft?: Record<string, string>;
  label?: string;
}) {
  const [open, setOpen] = useState(false),
    [request, setRequest] = useState(""),
    [answer, setAnswer] = useState(""),
    [reasoning, setReasoning] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [stopped, setStopped] = useState(false);
  const { me } = useAuth();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  async function run(text = request) {
    if (busy) return;
    const parsed = assistanceSchema.safeParse({ area, recordId, request: text, draft });
    if (!parsed.success) {
      setError("Enter a request of up to 6,000 characters.");
      return;
    }
    setRequest(text);
    setAnswer("");
    setReasoning("");
    setError("");
    setStopped(false);
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const response = await fetch("/api/assist", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error ?? "AI assistance is unavailable.");
      }
      if (!response.body) throw new Error("No AI response was returned.");
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsedEvents = decodeAiEvents(buffer);
        buffer = parsedEvents.remainder;
        for (const event of parsedEvents.events) {
          if (event.type === "text") setAnswer((prev) => prev + (event.text ?? ""));
          if (event.type === "reasoning") setReasoning((prev) => prev + (event.text ?? ""));
          if (event.type === "error") setError(event.text ?? "AI assistance failed.");
        }
      }
    } catch (cause) {
      if (controller.signal.aborted) setStopped(true);
      else setError(cause instanceof Error ? cause.message : "AI assistance failed.");
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }
  if (!me?.aiEnabled) return null;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) abort.current?.abort();
      }}
    >
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <BrainCircuit />
        {label}
      </Button>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl gap-4 overflow-y-auto rounded-lg p-5 sm:p-6">
        <DialogTitle className="flex items-center gap-2 pr-6">
          <BrainCircuit className="h-5 w-5 text-primary" />
          {draft ? "AI form review" : "DepositDesk AI"}
        </DialogTitle>
        <DialogDescription>
          {area === "reminders"
            ? "Draft only · No email will be sent"
            : "Suggestions only · No records or permissions will change"}
        </DialogDescription>
        <div className="flex flex-wrap gap-2">
          {(draft
            ? ["Review these draft details", "Suggest fields from the text below"]
            : prompts[area]
          ).map((prompt) => (
            <Button
              key={prompt}
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              className="h-auto min-h-8 whitespace-normal text-left"
              onClick={() =>
                run(
                  prompt === "Suggest fields from the text below"
                    ? `${prompt}: ${request}`
                    : prompt,
                )
              }
            >
              {prompt}
            </Button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
          className="space-y-3"
        >
          <Textarea
            aria-label="AI request"
            placeholder={
              draft
                ? "Paste deposit or loan details, or ask for a review…"
                : "What would you like to review or draft?"
            }
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            maxLength={6000}
            rows={3}
            disabled={busy}
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              AI-generated · Check before relying on it
            </span>
            {busy ? (
              <Button type="button" variant="outline" onClick={() => abort.current?.abort()}>
                <Square />
                Stop
              </Button>
            ) : (
              <Button type="submit" disabled={!request.trim()}>
                <ArrowUp />
                Generate
              </Button>
            )}
          </div>
        </form>
        {busy && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" />
            {answer ? "Writing…" : "Reviewing…"}
          </p>
        )}
        {reasoning && (
          <details className="border-t pt-3 text-sm text-muted-foreground">
            <summary className="cursor-pointer">Analysis</summary>
            <p className="mt-2 whitespace-pre-wrap break-words">{reasoning}</p>
          </details>
        )}
        {error && (
          <p
            role="alert"
            className="rounded-md border border-destructive bg-destructive-soft p-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        {answer && (
          <section aria-label="AI result" className="border-t pt-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">
                {stopped ? "Stopped draft" : busy ? "Drafting" : "AI suggestions"}
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title="Copy suggestions"
                aria-label="Copy suggestions"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(answer);
                    toast.success("Suggestions copied");
                  } catch {
                    toast.error("Could not copy suggestions");
                  }
                }}
              >
                <Copy />
              </Button>
            </div>
            <p className="whitespace-pre-wrap break-words text-sm leading-7">{answer}</p>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
