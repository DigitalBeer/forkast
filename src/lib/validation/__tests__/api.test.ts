import { describe, it, expect } from "vitest";
import { z } from "zod";
import { isValidIsoDate, parseJsonBody, parsePositiveIntId } from "../api";

describe("validation/api helpers", () => {
  describe("isValidIsoDate", () => {
    it("accepts real calendar YYYY-MM-DD dates", () => {
      expect(isValidIsoDate("2026-10-05")).toBe(true);
      expect(isValidIsoDate("2024-02-29")).toBe(true);
    });

    it("rejects impossible calendar dates and malformed strings", () => {
      expect(isValidIsoDate("2026-02-31")).toBe(false);
      expect(isValidIsoDate("2026-99-99")).toBe(false);
      expect(isValidIsoDate("not-a-date")).toBe(false);
      expect(isValidIsoDate("2026-10-5")).toBe(false);
    });
  });

  describe("parsePositiveIntId", () => {
    it("accepts positive integer strings", () => {
      expect(parsePositiveIntId("1")).toBe(1);
      expect(parsePositiveIntId("42")).toBe(42);
    });

    it("rejects zero, negatives, decimals, and trailing garbage", () => {
      expect(parsePositiveIntId("0")).toBeNull();
      expect(parsePositiveIntId("-5")).toBeNull();
      expect(parsePositiveIntId("1.5")).toBeNull();
      expect(parsePositiveIntId("12abc")).toBeNull();
      expect(parsePositiveIntId("")).toBeNull();
    });
  });

  describe("parseJsonBody", () => {
    const schema = z.object({ name: z.string().trim().min(1, "name required") });

    it("returns parsed data when JSON and schema are valid", async () => {
      const req = new Request("http://localhost/test", {
        method: "POST",
        body: JSON.stringify({ name: "  Pasta  " }),
      });
      const result = await parseJsonBody(req, schema);
      expect(result).toEqual({ ok: true, data: { name: "Pasta" } });
    });

    it("returns Invalid JSON body when JSON is malformed", async () => {
      const req = new Request("http://localhost/test", {
        method: "POST",
        body: "{bad json",
      });
      const result = await parseJsonBody(req, schema);
      expect(result).toEqual({ ok: false, error: "Invalid JSON body" });
    });

    it("returns schema error message when validation fails", async () => {
      const req = new Request("http://localhost/test", {
        method: "POST",
        body: JSON.stringify({ name: "   " }),
      });
      const result = await parseJsonBody(req, schema);
      expect(result).toEqual({ ok: false, error: "name required" });
    });
  });
});
