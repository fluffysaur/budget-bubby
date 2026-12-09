import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { firstIssue, toFieldErrors } from "../issues";
import { parseJson, readJson } from "../storage";
import { positiveNumberText, requiredText } from "../shared";

describe("issues", () => {
    const schema = z.object({
        name: requiredText("Add name"),
        amount: positiveNumberText("Add amount"),
    });

    it("firstIssue returns the first field's message", () => {
        const result = schema.safeParse({ name: "", amount: "" });
        expect(result.success).toBe(false);
        if (!result.success) expect(firstIssue(result.error)).toBe("Add name");
    });

    it("toFieldErrors keys one message per field", () => {
        const result = schema.safeParse({ name: "", amount: "-1" });
        if (result.success) throw new Error("expected failure");
        expect(toFieldErrors(result.error)).toEqual({
            name: "Add name",
            amount: "Add amount",
        });
    });
});

describe("positiveNumberText", () => {
    const schema = positiveNumberText("Bad");
    it.each(["", "abc", "0", "-3"])("rejects %j", (raw) => {
        expect(schema.safeParse(raw).success).toBe(false);
    });
    it("parses like parseFloat", () => {
        expect(schema.parse("12.5abc")).toBe(12.5);
    });
});

describe("readJson", () => {
    const schema = z.object({ count: z.number() });

    beforeEach(() => localStorage.clear());

    it("returns the fallback when the key is missing", () => {
        expect(readJson("k", schema, null)).toBeNull();
    });

    it("returns parsed data when valid", () => {
        localStorage.setItem("k", JSON.stringify({ count: 2 }));
        expect(readJson("k", schema, null)).toEqual({ count: 2 });
    });

    it("discards and removes invalid JSON or shape", () => {
        localStorage.setItem("k", "{oops");
        expect(readJson("k", schema, "fb")).toBe("fb");
        expect(localStorage.getItem("k")).toBeNull();

        localStorage.setItem("k", JSON.stringify({ count: "2" }));
        expect(readJson("k", schema, "fb")).toBe("fb");
        expect(localStorage.getItem("k")).toBeNull();
    });

    it("parseJson never throws", () => {
        expect(parseJson("nope", schema, 0)).toBe(0);
        expect(parseJson(null, schema, 0)).toBe(0);
    });
});
