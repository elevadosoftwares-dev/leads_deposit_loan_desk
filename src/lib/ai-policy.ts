import { z } from "zod";
export const assistanceSchema = z
  .object({
    area: z.enum(["deposits", "loans", "reminders", "exports", "users"]),
    recordId: z.string().uuid().optional(),
    request: z.string().trim().min(1).max(6000),
    draft: z.record(z.string().max(2000)).optional(),
  })
  .strict();
export type AssistanceInput = z.infer<typeof assistanceSchema>;
export function mayUseArea(area: AssistanceInput["area"], isAdmin: boolean) {
  return isAdmin || (area !== "exports" && area !== "users");
}
export function redactDraft(draft?: Record<string, string>) {
  return draft
    ? Object.fromEntries(
        Object.entries(draft)
          .filter(([key]) => !/account|email|password|token|requested_by|contact/i.test(key))
          .slice(0, 16),
      )
    : undefined;
}
export function decodeAiEvents(buffer: string) {
  const lines = buffer.split("\n");
  const remainder = lines.pop() ?? "";
  return {
    events: lines
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { type: string; text?: string }),
    remainder,
  };
}
