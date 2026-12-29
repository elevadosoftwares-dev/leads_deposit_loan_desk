import { describe, it, expect } from "vitest";
import { computeStatus } from "@/lib/deposits";

const today = new Date(2026, 10, 2); // 02 Nov 2026

describe("deposit status", () => {
  it("is Returned when fully paid back", () => {
    expect(computeStatus(4200, 4200, "2026-11-01", today)).toBe("Returned");
  });
  it("is Overdue past the return date", () => {
    expect(computeStatus(3500, 0, "2026-10-28", today)).toBe("Overdue");
  });
  it("is Due soon within 7 days", () => {
    expect(computeStatus(2800, 0, "2026-11-09", today)).toBe("Due soon");
  });
  it("is Active more than 7 days out", () => {
    expect(computeStatus(5000, 0, "2026-11-15", today)).toBe("Active");
  });
});
