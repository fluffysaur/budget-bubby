import { describe, expect, it } from "vitest";
import { isExpenseVisibleForPerspective } from "../expenseFilter";

describe("isExpenseVisibleForPerspective", () => {
    const minePersonal = { payer_id: "m1", is_shared: false };
    const partnerPersonal = { payer_id: "m2", is_shared: false };
    const partnerShared = { payer_id: "m2", is_shared: true };
    const mineShared = { payer_id: "m1", is_shared: true };

    it("includes every expense in household view", () => {
        expect(
            isExpenseVisibleForPerspective(partnerPersonal, "household", "m1"),
        ).toBe(true);
        expect(
            isExpenseVisibleForPerspective(partnerShared, "household", "m1"),
        ).toBe(true);
    });

    it("includes own expenses and partner-paid shared expenses in single-member view", () => {
        expect(
            isExpenseVisibleForPerspective(minePersonal, "personal", "m1"),
        ).toBe(true);
        expect(
            isExpenseVisibleForPerspective(mineShared, "personal", "m1"),
        ).toBe(true);
        expect(
            isExpenseVisibleForPerspective(partnerShared, "personal", "m1"),
        ).toBe(true);
        expect(
            isExpenseVisibleForPerspective(partnerPersonal, "personal", "m1"),
        ).toBe(false);
    });

    it("returns false when activeMemberId is unresolved in single-member view", () => {
        expect(
            isExpenseVisibleForPerspective(minePersonal, "personal", null),
        ).toBe(false);
        expect(
            isExpenseVisibleForPerspective(partnerShared, "personal", undefined),
        ).toBe(false);
    });
});
