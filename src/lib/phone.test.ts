import { describe, expect, it } from "vitest";

import { formatPhone, normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it.each([
    "06 12 34 56 78",
    "0612345678",
    "06.12.34.56.78",
    "+33 6 12 34 56 78",
    "+33612345678",
  ])("reads %s as a French mobile number", (input) => {
    expect(normalizePhone(input)).toBe("+33612345678");
  });

  it("keeps numbers from other countries", () => {
    expect(normalizePhone("+49 1512 3456789")).toBe("+4915123456789");
  });

  it.each(["", "12", "06 12 34", "not a phone", "+33 6 12 34 56 78 90"])(
    "refuses %j",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );
});

describe("formatPhone", () => {
  it("writes French numbers the French way", () => {
    expect(formatPhone("+33612345678")).toBe("06 12 34 56 78");
  });

  it("writes other numbers with their country code", () => {
    expect(formatPhone("+4915123456789")).toBe("+49 1512 3456789");
  });
});
