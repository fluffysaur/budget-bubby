import { describe, expect, it } from "vitest";
import type { CreditCardStatement } from "../../types/finance";
import { filterStatementsForPerspective } from "../financialFormulas";

function makeStatement(
    id: string,
    ownerId?: string,
    hasCard = true,
): CreditCardStatement {
    return {
        id,
        household_id: "hh1",
        card_id: `card-${id}`,
        month: "2026-11",
        statement_amount: 100,
        due_date: "2026-12-05",
        is_paid: false,
        card: hasCard
            ? {
                  id: `card-${id}`,
                  household_id: "hh1",
                  owner_id: ownerId ?? "",
                  name: `Card ${id}`,
                  bank: "DBS",
                  billing_day: 15,
                  due_day: 5,
                  color: "#3b82f6",
                  is_active: true,
              }
            : undefined,
    };
}

describe("filterStatementsForPerspective", () => {
    const mine = makeStatement("s1", "m1");
    const partner = makeStatement("s2", "m2");
    const unowned = makeStatement("s3", "");
    const orphan = makeStatement("s4", undefined, false);

    it("returns all statements in household view", () => {
        expect(
            filterStatementsForPerspective(
                [mine, partner, unowned, orphan],
                "household",
                "m1",
            ).map((s) => s.id),
        ).toEqual(["s1", "s2", "s3", "s4"]);
    });

    it("includes own and unowned card statements and excludes partner or orphan statements in single-member view", () => {
        expect(
            filterStatementsForPerspective(
                [mine, partner, unowned, orphan],
                "personal",
                "m1",
            ).map((s) => s.id),
        ).toEqual(["s1", "s3"]);
    });

    it("returns empty when activeMemberId is unresolved in single-member view", () => {
        expect(
            filterStatementsForPerspective(
                [mine, partner, unowned, orphan],
                "personal",
                undefined,
            ),
        ).toEqual([]);
    });
});
