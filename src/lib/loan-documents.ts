export const MAX_LOAN_DOCUMENT_BYTES = 10 * 1024 * 1024;
export type LoanDocumentKind = "letter-from-bank" | "payment-plan";

export function validateLoanDocument(file: Pick<File, "name" | "size" | "type">) {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return "Choose a PDF file";
  if (file.size === 0) return "The PDF file is empty";
  if (file.size > MAX_LOAN_DOCUMENT_BYTES) return "PDF must be 10 MB or smaller";
  return null;
}

/** Served by src/routes/api/loan-documents.$id.$kind.ts to approved users only. */
export function loanDocumentUrl(loanId: string, kind: LoanDocumentKind) {
  return `/api/loan-documents/${loanId}/${kind}`;
}
