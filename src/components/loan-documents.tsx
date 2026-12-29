import { useRef } from "react";
import { Download, FileText, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loanDocumentUrl, validateLoanDocument, type LoanDocumentKind } from "@/lib/loan-documents";

export function LoanDocumentDownload({
  loanId,
  kind,
  label,
}: {
  loanId: string;
  kind: LoanDocumentKind;
  label: string;
}) {
  return (
    <Button variant="outline" size="sm" className="shrink-0" asChild>
      <a href={loanDocumentUrl(loanId, kind)} download aria-label={`Download ${label}`}>
        <Download />
        Download
      </a>
    </Button>
  );
}

export function LoanDocumentCard({
  loanId,
  kind,
  label,
}: {
  loanId: string;
  kind: LoanDocumentKind;
  label: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border bg-card p-4">
      <FileText className="h-6 w-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{label}</p>
        <p className="mt-1 text-xs text-muted-foreground">PDF attachment</p>
      </div>
      <LoanDocumentDownload loanId={loanId} kind={kind} label={label} />
    </div>
  );
}

export function LoanDocumentField({
  kind,
  label,
  loanId,
  file,
  onFile,
  onRemove,
}: {
  kind: LoanDocumentKind;
  label: string;
  /** The loan holding a stored document of this kind; null when there is none. */
  loanId: string | null;
  file: File | null;
  onFile: (file: File | null) => void;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    const error = validateLoanDocument(selected);
    if (error) {
      toast.error(error);
      event.target.value = "";
      return;
    }
    onFile(selected);
  }
  function clear() {
    if (file) onFile(null);
    else onRemove();
    if (inputRef.current) inputRef.current.value = "";
  }
  return (
    <div className="space-y-2">
      <Label htmlFor={kind} className="font-semibold">
        {label}
      </Label>
      <Input
        ref={inputRef}
        id={kind}
        type="file"
        accept="application/pdf,.pdf"
        onChange={choose}
        className="h-auto cursor-pointer py-2 file:mr-3 file:cursor-pointer file:rounded-md file:bg-primary-soft file:px-3 file:py-1.5 file:font-semibold file:text-primary"
      />
      <p className="text-xs text-muted-foreground">PDF only, up to 10 MB.</p>
      {(file || loanId) && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-md border p-3">
          <FileText className="h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {file ? file.name : "Current PDF attached"}
            </p>
            {file && loanId && (
              <p className="mt-1 text-xs text-muted-foreground">Replaces the current document</p>
            )}
          </div>
          {!file && loanId && <LoanDocumentDownload loanId={loanId} kind={kind} label={label} />}
          <Button type="button" variant="ghost" size="sm" onClick={clear}>
            <X />
            {file ? "Clear" : "Remove"}
          </Button>
        </div>
      )}
    </div>
  );
}
