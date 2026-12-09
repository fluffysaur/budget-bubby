import { z } from "zod";

/** Rate lookup for a non-SGD row: override, else the built-in default. */
export type RateFor = (currency: string) => number | undefined;

/**
 * One Bulk Add row. Every rule runs (no early exit) so each field gets its
 * own message. Blank rows are skipped by the caller before parsing.
 */
export function makeBulkRowSchema(ctx: {
    rateFor: RateFor;
    parseAmount: (raw: string) => number;
}) {
    return z
        .object({
            amount: z
                .string()
                .refine((raw) => ctx.parseAmount(raw) > 0, "Add amount"),
            item: z.string().trim().min(1, "Add description"),
            categoryId: z.string(),
            goalId: z.string().nullable(),
            currency: z.string(),
        })
        .superRefine((row, issue) => {
            if (!row.goalId && !row.categoryId) {
                issue.addIssue({
                    code: "custom",
                    path: ["category"],
                    message: "Pick category",
                });
            }
            if (row.currency !== "SGD") {
                const rate = ctx.rateFor(row.currency);
                if (!rate || rate <= 0) {
                    issue.addIssue({
                        code: "custom",
                        path: ["rate"],
                        message: "Set rate",
                    });
                }
            }
        });
}
