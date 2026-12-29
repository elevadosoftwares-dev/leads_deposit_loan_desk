import { describe, expect, it } from "vitest";
import { MAX_LOAN_DOCUMENT_BYTES, validateLoanDocument } from "@/lib/loan-documents";

describe("loan document validation", () => {
  it("accepts a PDF within the 10 MB limit", () => {
    expect(
      validateLoanDocument({ name: "bank-letter.pdf", type: "application/pdf", size: 1024 }),
    ).toBeNull();
  });
  it("rejects files that are not PDFs", () => {
    expect(
      validateLoanDocument({
        name: "letter.docx",
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size: 1024,
      }),
    ).toBe("Choose a PDF file");
  });
  it("rejects PDFs larger than 10 MB", () => {
    expect(
      validateLoanDocument({
        name: "payment-plan.pdf",
        type: "application/pdf",
        size: MAX_LOAN_DOCUMENT_BYTES + 1,
      }),
    ).toBe("PDF must be 10 MB or smaller");
  });
});
