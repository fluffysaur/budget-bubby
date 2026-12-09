/**
 * Form schemas: each keeps the exact message the modal showed before Zod.
 */
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { firstIssue } from "../issues";
import {
    addAccountFormSchema,
    balanceTextSchema,
    editAccountFormSchema,
    snapshotEditSchema,
    statementAmountSchema,
} from "../accounts";
import { creditCardFormSchema } from "../creditCards";
import {
    milesGoalFormSchema,
    milesPoolFormSchema,
    milesTransferSchema,
} from "../miles";
import { makeExpenseFormSchema } from "../expenses";
import { haircutFormSchema, makeGoalFormSchema } from "../goals";
import { dropCoinSchema, piggyFormSchema } from "../piggy";
import { categoryFormSchema } from "../categories";
import {
    allocationTotalSchema,
    budgetCategoryNameSchema,
    budgetEditorSchema,
} from "../budget";
import { bonusDetailsHint, bonusDetailsSchema } from "../bonus";

function issueOf(schema: z.ZodType, input: unknown): string | null {
    const result = schema.safeParse(input);
    return result.success ? null : firstIssue(result.error);
}

describe("accounts", () => {
    const valid = {
        name: "Savings",
        balance: "-12.5",
        originChosen: true,
        ownerId: "m1",
    };

    it("parses a valid new account", () => {
        expect(addAccountFormSchema.parse(valid)).toEqual({
            ...valid,
            balance: -12.5,
        });
    });

    it.each([
        [{ name: " " }, "Please provide an account name."],
        [{ balance: "" }, "Please enter a valid numeric starting balance."],
        [{ originChosen: false }, "Please choose where this money is from."],
        [{ ownerId: "" }, "Please select an account owner."],
    ])("add account rejects %o", (patch, message) => {
        expect(issueOf(addAccountFormSchema, { ...valid, ...patch })).toBe(
            message,
        );
    });

    it("keeps the old rule order", () => {
        expect(
            issueOf(addAccountFormSchema, {
                ...valid,
                originChosen: false,
                ownerId: "",
            }),
        ).toBe("Please choose where this money is from.");
    });

    it("edit, balance, snapshot and statement messages", () => {
        expect(issueOf(editAccountFormSchema, { name: "" })).toBe(
            "Account name is required.",
        );
        expect(issueOf(balanceTextSchema, "x")).toBe(
            "Please enter a valid numeric balance",
        );
        expect(balanceTextSchema.parse("-3")).toBe(-3);
        expect(issueOf(snapshotEditSchema, { balance: "", date: "" })).toBe(
            "Enter a valid balance",
        );
        expect(issueOf(snapshotEditSchema, { balance: "1", date: "" })).toBe(
            "Pick a date",
        );
        expect(statementAmountSchema.parse("0")).toBe(0);
        expect(issueOf(statementAmountSchema, "-1")).toBe("Enter an amount");
    });
});

describe("creditCardFormSchema", () => {
    const valid = {
        name: "Card",
        bank: " Bank ",
        last4: "",
        billingDay: 15,
        dueDay: "5",
        creditLimit: "",
        ownerId: "m1",
    };

    it("parses days and an empty limit", () => {
        expect(creditCardFormSchema.parse(valid)).toMatchObject({
            bank: "Bank",
            billingDay: 15,
            dueDay: 5,
            creditLimit: null,
        });
    });

    it.each([
        [{ name: "" }, "Please enter a card name"],
        [{ bank: " " }, "Enter a bank"],
        [{ last4: "123" }, "Last 4 digits only"],
        [{ last4: "12a4" }, "Last 4 digits only"],
        [{ billingDay: "" }, "Day must be 1-31"],
        [{ billingDay: 32 }, "Day must be 1-31"],
        [{ dueDay: "1.5" }, "Day must be 1-31"],
        [{ creditLimit: "-1" }, "Please enter a valid credit limit"],
        [{ creditLimit: "abc" }, "Please enter a valid credit limit"],
        [{ ownerId: "" }, "Please select a cardholder."],
    ])("rejects %o", (patch, message) => {
        expect(issueOf(creditCardFormSchema, { ...valid, ...patch })).toBe(
            message,
        );
    });
});

describe("miles", () => {
    const pool = {
        name: "Pool",
        ownerId: "m1",
        balance: "",
        expiringPoints: null,
    };

    it("reads a blank balance as 0 and no expiry as null", () => {
        expect(milesPoolFormSchema.parse(pool)).toMatchObject({
            balance: 0,
            expiringPoints: null,
        });
        expect(
            milesPoolFormSchema.parse({ ...pool, expiringPoints: " " })
                .expiringPoints,
        ).toBeNull();
    });

    it.each([
        [{ name: "" }, "Enter a pool name."],
        [{ ownerId: "" }, "Select a household member."],
        [{ balance: "-1" }, "Balance must be 0 or greater."],
        [{ expiringPoints: "x" }, "Expiring points must be 0 or greater."],
        [{ balance: "1.5" }, "Balance must be a whole number."],
        [{ expiringPoints: "2.5" }, "Expiring points must be a whole number."],
    ])("pool rejects %o", (patch, message) => {
        expect(issueOf(milesPoolFormSchema, { ...pool, ...patch })).toBe(
            message,
        );
    });

    it("goal and transfer messages", () => {
        expect(
            issueOf(milesGoalFormSchema, { name: "", targetMiles: "" }),
        ).toBe("Enter a goal title.");
        expect(
            issueOf(milesGoalFormSchema, { name: "Trip", targetMiles: "" }),
        ).toBe("Target miles must be greater than 0.");
        expect(
            issueOf(milesTransferSchema, { milesReceived: 0, fee: "" }),
        ).toBe("Miles received must be greater than 0.");
        expect(
            issueOf(milesTransferSchema, { milesReceived: 10, fee: "-1" }),
        ).toBe("Transfer fee must be 0 or greater.");
        expect(
            milesTransferSchema.parse({ milesReceived: 10, fee: "" }).fee,
        ).toBe(0);
    });
});

describe("makeExpenseFormSchema", () => {
    const draft = {
        amount: 12,
        item: "Lunch",
        isGoalSpend: false,
        selectedGoalId: "",
        categoryId: "c1",
    };
    const strict = makeExpenseFormSchema({
        hasCategories: true,
        categoryOptional: false,
    });

    it.each([
        [{ amount: NaN }, "Please enter a valid expense amount greater than 0"],
        [{ amount: 0 }, "Please enter a valid expense amount greater than 0"],
        [{ item: " " }, "Please enter a description for this expense"],
        [
            { isGoalSpend: true },
            "Please select which savings goal funds this expense",
        ],
        [{ categoryId: "" }, "Please pick a category for this expense"],
        [{ date: "" }, "Pick a date"],
    ])("rejects %o", (patch, message) => {
        expect(issueOf(strict, { ...draft, ...patch })).toBe(message);
    });

    it("lets an old uncategorised expense stay uncategorised", () => {
        const lenient = makeExpenseFormSchema({
            hasCategories: true,
            categoryOptional: true,
        });
        expect(lenient.safeParse({ ...draft, categoryId: "" }).success).toBe(
            true,
        );
    });
});

describe("goals", () => {
    const goal = { title: "Trip", target: 100, targetDate: "2027-01" };

    it("uses the buffer message for buffer goals", () => {
        expect(
            issueOf(makeGoalFormSchema({ isBuffer: true }), {
                ...goal,
                target: 0,
            }),
        ).toBe("Log spending to size it");
        expect(
            issueOf(makeGoalFormSchema({ isBuffer: false }), {
                ...goal,
                target: 0,
            }),
        ).toBe("Target must exceed 0");
    });

    it("title and date messages", () => {
        const schema = makeGoalFormSchema({ isBuffer: false });
        expect(issueOf(schema, { ...goal, title: " " })).toBe("Add a title");
        expect(issueOf(schema, { ...goal, targetDate: "" })).toBe(
            "Please select a target completion date",
        );
    });

    it("haircut ranges", () => {
        expect(haircutFormSchema.parse({ pct: "12.5", months: "24" })).toEqual({
            pct: 12.5,
            months: 24,
        });
        expect(issueOf(haircutFormSchema, { pct: "101", months: "1" })).toBe(
            "Discount is 0–100%",
        );
        expect(issueOf(haircutFormSchema, { pct: "10", months: "1.5" })).toBe(
            "Window is 0–120 months",
        );
    });
});

describe("piggy", () => {
    const piggy = { name: " Jar ", target: "50", hasOwner: true };

    it.each([
        [{ name: "" }, "Enter a name up to 40 characters."],
        [{ name: "x".repeat(41) }, "Enter a name up to 40 characters."],
        [{ target: "0" }, "Target amount must be above $0."],
        [{ hasOwner: false }, "Switch to Shared or sign in as a member."],
    ])("rejects %o", (patch, message) => {
        expect(issueOf(piggyFormSchema, { ...piggy, ...patch })).toBe(message);
    });

    it("trims the name and parses coins", () => {
        expect(piggyFormSchema.parse(piggy).name).toBe("Jar");
        expect(dropCoinSchema.parse("5")).toBe(5);
        expect(issueOf(dropCoinSchema, "")).toBe("Enter an amount above $0.");
    });
});

describe("categories and budget", () => {
    it("category names", () => {
        expect(issueOf(categoryFormSchema, { name: "" })).toBe(
            "Please provide a category name.",
        );
        expect(issueOf(budgetCategoryNameSchema, " ")).toBe(
            "Please enter a category name.",
        );
    });

    it("allocation total and salary, in that order", () => {
        expect(allocationTotalSchema.safeParse(99.995).success).toBe(true);
        expect(
            issueOf(budgetEditorSchema, {
                totalPercentage: 90,
                grossSalary: "",
                cpfRate: "20",
            }),
        ).toBe("Must total 100%");
        expect(
            issueOf(budgetEditorSchema, {
                totalPercentage: 100,
                grossSalary: "0",
                cpfRate: "20",
            }),
        ).toBe("Enter a salary");
        for (const cpfRate of ["-1", "101"]) {
            expect(
                issueOf(budgetEditorSchema, {
                    totalPercentage: 100,
                    grossSalary: "5000",
                    cpfRate,
                }),
            ).toBe("CPF rate is 0-100%");
        }
        expect(
            budgetEditorSchema.safeParse({
                totalPercentage: 100,
                grossSalary: "5000",
                cpfRate: "",
            }).success,
        ).toBe(true);
    });
});

describe("bonus details", () => {
    const details = {
        recipientId: "m1",
        receivedOn: "2026-12-01",
        gross: 1000,
        cpf: 200,
    };
    const hint = (patch: Partial<typeof details>) =>
        bonusDetailsHint(
            bonusDetailsSchema.safeParse({ ...details, ...patch }).error,
        );

    it("hints in the old order and stays quiet on a zero gross", () => {
        expect(hint({})).toBeNull();
        expect(hint({ recipientId: "" })).toBe("Pick a recipient.");
        expect(hint({ receivedOn: "" })).toBe("Pick the date received.");
        expect(hint({ gross: 0 })).toBeNull();
        expect(hint({ cpf: 1001 })).toBe("CPF can't exceed gross.");
        expect(
            bonusDetailsSchema.safeParse({ ...details, gross: 0 }).success,
        ).toBe(false);
    });
});
