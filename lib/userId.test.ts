import { describe, expect, it } from "vitest";
import { parseUserId } from "@/lib/userId";

describe("parseUserId", () => {
  describe("empty values mean no filter", () => {
    it.each([
      ["an empty string", ""],
      ["only spaces", "   "],
      ["null (missing query param)", null],
    ])("%s", (_label, value) => {
      expect(parseUserId(value)).toEqual({ valid: true, userId: null });
    });
  });

  describe("positive whole numbers are valid", () => {
    it.each([
      ["3", 3],
      [" 3 ", 3], // trimmed
      ["03", 3], // normalized, so "03" and "3" share one cache entry
      ["10", 10],
    ])("%j → %i", (value, expected) => {
      expect(parseUserId(value)).toEqual({ valid: true, userId: expected });
    });
  });

  describe("anything else is invalid", () => {
    it.each(["0", "-1", "1.5", "abc", "3a", "1e2"])("%j", (value) => {
      expect(parseUserId(value)).toEqual({ valid: false });
    });
  });
});
