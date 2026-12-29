import { describe, expect, it } from "vitest";
import { assistanceSchema, mayUseArea, redactDraft, decodeAiEvents } from "@/lib/ai-policy";
describe("assist-and-suggest boundaries", () => {
  it("allows viewer financial reviews", () => {
    expect(mayUseArea("deposits", false)).toBe(true);
    expect(mayUseArea("loans", false)).toBe(true);
    expect(mayUseArea("reminders", false)).toBe(true);
  });
  it("reserves export and access reviews for admins", () => {
    expect(mayUseArea("users", false)).toBe(false);
    expect(mayUseArea("exports", false)).toBe(false);
    expect(mayUseArea("users", true)).toBe(true);
    expect(mayUseArea("exports", true)).toBe(true);
  });
  it("rejects client write actions", () => {
    expect(
      assistanceSchema.safeParse({ area: "loans", request: "Review", action: "pay" }).success,
    ).toBe(false);
  });
  it("omits account and credential fields", () => {
    expect(
      redactDraft({
        amount: "1200",
        repayment_account: "12345",
        reminder_email: "private@example.com",
        bank_contact_name: "Priya Raman",
        bank_contact_details: "priya.raman@dbs.com",
        password: "secret",
      }),
    ).toEqual({ amount: "1200" });
  });
  it("preserves split stream frames", () => {
    const first = decodeAiEvents('{"type":"text","text":"Hello"}\n{"type":"text",');
    expect(first.events).toEqual([{ type: "text", text: "Hello" }]);
    expect(decodeAiEvents(first.remainder + '"text":" world"}\n').events).toEqual([
      { type: "text", text: " world" },
    ]);
  });
});
