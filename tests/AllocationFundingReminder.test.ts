import { describe, it, expect, beforeEach } from "vitest";
import {
    checkAllocationFundingReminder,
    getAllocationFundingStage,
    getUnfundedAllocations,
} from "../src/lib/reminders/rules";
import { classifyReminder } from "../src/lib/reminders/push";
import { isFundingTrackedCategory } from "../src/lib/financialFormulas";
import {
    columnSupport,
    resetCategoryGroupColumnSupport,
    writeNotificationPrefsRow,
} from "../src/services/supabase/shared";
import type {
    Category,
    MonthlyBudgetCategoryDetail,
    MonthlyBudgetDetail,
} from "../src/types/finance";

function cat(name: string, extra: Partial<Category> = {}): Category {
    return {
        id: `cat-${name.toLowerCase()}`,
        household_id: "hh-1",
        name,
        color: "",
        icon: "",
        is_system: false,
        ...extra,
    };
}

function row(
    category: Category,
    allocated: number,
    spent = 0,
): MonthlyBudgetCategoryDetail {
    return {
        id: `mbc-${category.id}`,
        monthly_budget_id: "b-1",
        category_id: category.id,
        percentage: 0,
        allocated_amount: allocated,
        category,
        actualSpent: spent,
    };
}

function budget(
    categories: MonthlyBudgetCategoryDetail[],
    month = "2026-11",
): MonthlyBudgetDetail {
    return {
        budget: {
            id: "b-1",
            household_id: "hh-1",
            owner_id: "mem-1",
            month,
            gross_salary: 5000,
            bonus: 0,
            cpf_deduction: 1000,
            taxes_deduction: 0,
            insurance_deduction: 0,
            after_deductions: 4000,
            is_locked: false,
        },
        disposablePool: 4000,
        totalSpent: 0,
        totalRemaining: 4000,
        categories,
    };
}

const investments = cat("Investments", { group: "allocation" });
const tithing = cat("Tithing", { group: "allocation" });
const savings = cat("Savings", { group: "allocation" });
const food = cat("Food", { group: "spendable" });

/** Noon SGT on a November 2026 day. */
const nov = (day: number) =>
    new Date(`2026-11-${String(day).padStart(2, "0")}T12:00:00`);

describe("isFundingTrackedCategory", () => {
    it("tracks allocations, never spendable categories", () => {
        expect(isFundingTrackedCategory(investments)).toBe(true);
        expect(isFundingTrackedCategory(food)).toBe(false);
        expect(isFundingTrackedCategory(undefined)).toBe(false);
    });

    it("skips Savings when the column is missing, honours it when stored", () => {
        expect(isFundingTrackedCategory(savings)).toBe(false);
        expect(
            isFundingTrackedCategory({ ...savings, track_funding: true }),
        ).toBe(true);
        expect(
            isFundingTrackedCategory({ ...investments, track_funding: false }),
        ).toBe(false);
    });
});

describe("getUnfundedAllocations", () => {
    it("treats an allocation as covered once logged >= allocated", () => {
        const detail = budget([row(investments, 500, 500)]);
        expect(getUnfundedAllocations(detail)).toEqual([]);
    });

    it("reports the remaining amount for partial funding", () => {
        const detail = budget([row(investments, 500, 200)]);
        expect(getUnfundedAllocations(detail)).toEqual([
            {
                categoryId: investments.id,
                name: "Investments",
                allocated: 500,
                logged: 200,
                remaining: 300,
            },
        ]);
    });

    it("excludes untracked, spendable and $0 rows", () => {
        const detail = budget([
            row(savings, 1000),
            row(food, 400),
            row({ ...tithing, track_funding: false }, 300),
            row(investments, 0),
        ]);
        expect(getUnfundedAllocations(detail)).toEqual([]);
    });

    it("has nothing to check when there is no budget", () => {
        expect(getUnfundedAllocations(budget([]))).toEqual([]);
    });
});

describe("getAllocationFundingStage", () => {
    it("starts on payday + offset (defaults 15 + 3)", () => {
        expect(getAllocationFundingStage(nov(17))).toBeNull();
        expect(getAllocationFundingStage(nov(18))).toBe("payday");
        expect(getAllocationFundingStage(nov(26))).toBe("payday");
    });

    it("switches to the final nudge 3 days before month end", () => {
        // November has 30 days: final from the 27th
        expect(getAllocationFundingStage(nov(27))).toBe("final");
        expect(getAllocationFundingStage(nov(30))).toBe("final");
    });

    it("clamps payday to month end", () => {
        // Payday 31 in November = the 30th; offset 0
        expect(getAllocationFundingStage(nov(29), 31, 0)).toBeNull();
        expect(getAllocationFundingStage(nov(30), 31, 0)).toBe("payday");
        // February 2027 has 28 days
        expect(
            getAllocationFundingStage(new Date("2027-02-28T12:00:00"), 30, 0),
        ).toBe("payday");
    });

    it("sends only one nudge when payday + offset is past the final day", () => {
        // Payday 25 + 3 = 28th, after the 27th final day
        expect(getAllocationFundingStage(nov(27), 25, 3)).toBeNull();
        expect(getAllocationFundingStage(nov(28), 25, 3)).toBe("payday");
        expect(getAllocationFundingStage(nov(30), 25, 3)).toBe("payday");
        // Nudge day capped at month end
        expect(getAllocationFundingStage(nov(30), 28, 14)).toBe("payday");
    });

    it("nudges on payday itself with a 0 offset", () => {
        expect(getAllocationFundingStage(nov(1), 1, 0)).toBe("payday");
    });
});

describe("checkAllocationFundingReminder", () => {
    const detail = budget([
        row(investments, 500, 200),
        row(tithing, 300),
        row(savings, 1000),
    ]);

    it("is silent before the nudge day", () => {
        expect(checkAllocationFundingReminder(detail, nov(10), "mem-1")).toBe(
            null,
        );
    });

    it("rolls up every unfunded allocation into one reminder", () => {
        const r = checkAllocationFundingReminder(detail, nov(18), "mem-1");
        expect(r).not.toBeNull();
        expect(r?.type).toBe("allocation_funding");
        expect(r?.id).toBe("reminder-allocation-funding-payday-mem-1-2026-11");
        expect(r?.title).toBe("Fund Allocations");
        expect(r?.message).toMatch(/^Investments S\$300\.00 left \+ 1 more$/);
        expect(r?.data?.allocations).toEqual([
            { categoryId: investments.id, name: "Investments", remaining: 300 },
            { categoryId: tithing.id, name: "Tithing", remaining: 300 },
        ]);
    });

    it("uses a new key for the final nudge so it pushes a second time", () => {
        const r = checkAllocationFundingReminder(detail, nov(28), "mem-1");
        expect(r?.id).toBe("reminder-allocation-funding-final-mem-1-2026-11");
        expect(r?.title).toBe("Month Ends Soon");
        expect(r?.severity).toBe("warning");
    });

    it("is silent once everything is covered", () => {
        const covered = budget([
            row(investments, 500, 500),
            row(tithing, 300, 350),
        ]);
        expect(checkAllocationFundingReminder(covered, nov(28), "mem-1")).toBe(
            null,
        );
    });

    it("respects a custom payday and offset", () => {
        expect(
            checkAllocationFundingReminder(detail, nov(5), "mem-1", 1, 3),
        ).not.toBeNull();
        expect(
            checkAllocationFundingReminder(detail, nov(18), "mem-1", 20, 3),
        ).toBeNull();
    });

    it("waits for the morning digest", () => {
        const r = checkAllocationFundingReminder(detail, nov(18), "mem-1");
        expect(r && classifyReminder(r)).toBe("routine");
    });
});

describe("writeNotificationPrefsRow (live DB compat)", () => {
    beforeEach(() => resetCategoryGroupColumnSupport());

    const prefsRow = {
        member_id: "mem-1",
        push_enabled: true,
        allocation_funding_alerts: true,
        payday_day: 15,
        funding_nudge_offset_days: 3,
    };

    it("retries without the funding columns when the DB lacks them", async () => {
        const payloads: object[] = [];
        const result = await writeNotificationPrefsRow(prefsRow, (payload) => {
            payloads.push(payload);
            return Promise.resolve(
                payloads.length === 1
                    ? { data: null, error: { code: "PGRST204" } }
                    : { data: payload, error: null },
            );
        });
        expect(result.error).toBeNull();
        expect(payloads).toHaveLength(2);
        expect(payloads[1]).toEqual({ member_id: "mem-1", push_enabled: true });
        expect(columnSupport.notificationFundingPrefs).toBe(false);

        // Later writes skip the columns straight away
        const later: object[] = [];
        await writeNotificationPrefsRow(prefsRow, (payload) => {
            later.push(payload);
            return Promise.resolve({ data: null, error: null });
        });
        expect(later).toEqual([{ member_id: "mem-1", push_enabled: true }]);
    });

    it("writes the full row once the migration has run", async () => {
        const payloads: object[] = [];
        await writeNotificationPrefsRow(prefsRow, (payload) => {
            payloads.push(payload);
            return Promise.resolve({ data: null, error: null });
        });
        expect(payloads).toEqual([prefsRow]);
        expect(columnSupport.notificationFundingPrefs).toBe(true);
    });

    it("passes other errors through without retrying", async () => {
        let calls = 0;
        const result = await writeNotificationPrefsRow(prefsRow, () => {
            calls += 1;
            return Promise.resolve({
                data: null,
                error: { code: "42501", message: "denied" },
            });
        });
        expect(calls).toBe(1);
        expect(result.error?.code).toBe("42501");
    });
});
