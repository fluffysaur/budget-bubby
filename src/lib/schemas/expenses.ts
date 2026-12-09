import { z } from "zod";

export interface ExpenseFormContext {
    /** The household has categories to pick from. */
    hasCategories: boolean;
    /**
     * An existing uncategorised expense may stay uncategorised, unless it is
     * being moved off a goal.
     */
    categoryOptional: boolean;
}

/** Add/Edit Expense form, checked against the form draft. */
export function makeExpenseFormSchema(ctx: ExpenseFormContext) {
    return z
        .object({
            amount: z
                .number({
                    error: "Please enter a valid expense amount greater than 0",
                })
                .positive("Please enter a valid expense amount greater than 0"),
            item: z
                .string()
                .trim()
                .min(1, "Please enter a description for this expense"),
            /** Optional for callers without a date; blank is rejected. */
            date: z.string().min(1, "Pick a date").optional(),
            isGoalSpend: z.boolean(),
            selectedGoalId: z.string().nullish(),
            categoryId: z.string().nullish(),
        })
        .superRefine((draft, issue) => {
            if (draft.isGoalSpend && !draft.selectedGoalId) {
                issue.addIssue({
                    code: "custom",
                    path: ["selectedGoalId"],
                    message:
                        "Please select which savings goal funds this expense",
                });
                return;
            }
            if (
                !draft.isGoalSpend &&
                !draft.categoryId &&
                ctx.hasCategories &&
                !ctx.categoryOptional
            ) {
                issue.addIssue({
                    code: "custom",
                    path: ["categoryId"],
                    message: "Please pick a category for this expense",
                });
            }
        });
}
