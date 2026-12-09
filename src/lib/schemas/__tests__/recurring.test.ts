import { describe, expect, it } from "vitest";
import { recurringFormSchema, type RecurringFormInput } from "../recurring";
import { firstIssue } from "../issues";

const valid: RecurringFormInput = {
    name: "  Home insurance ",
    amount: "120.5",
    frequency: "annually",
    dueDay: "",
    startDate: "",
    endDate: "",
};

function issue(input: Partial<RecurringFormInput>): string | null {
    const result = recurringFormSchema.safeParse({ ...valid, ...input });
    return result.success ? null : firstIssue(result.error);
}

describe("recurringFormSchema", () => {
    it("parses a valid form", () => {
        const result = recurringFormSchema.parse({ ...valid, dueDay: " 15 " });
        expect(result).toMatchObject({
            name: "Home insurance",
            amount: 120.5,
            dueDay: 15,
        });
    });

    it("allows no due day for yearly items", () => {
        expect(recurringFormSchema.parse(valid).dueDay).toBeNull();
    });

    it.each([
        [{ name: "  " }, "Name is required."],
        [{ amount: "" }, "Valid amount is required."],
        [{ amount: "abc" }, "Valid amount is required."],
        [{ amount: "0" }, "Valid amount is required."],
        [{ frequency: "monthly" as const }, "Due day is required for monthly items."],
        [{ dueDay: "0" }, "Due day must be between 1 and 31."],
        [{ dueDay: "32" }, "Due day must be between 1 and 31."],
        [{ dueDay: "2.5" }, "Due day must be between 1 and 31."],
        [
            { startDate: "2026-05-01", endDate: "2026-04-30" },
            "End date must be on or after start date.",
        ],
    ])("rejects %o with its message", (input, message) => {
        expect(issue(input)).toBe(message);
    });

    it("reports the first rule in the old order", () => {
        expect(issue({ name: "", amount: "", frequency: "monthly" })).toBe(
            "Name is required.",
        );
        expect(issue({ amount: "", frequency: "monthly" })).toBe(
            "Valid amount is required.",
        );
    });
});
