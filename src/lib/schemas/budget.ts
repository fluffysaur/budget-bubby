import { z } from "zod";
import { positiveNumberText } from "./shared";

/** Allocation percentages must add up to 100 (to the cent). */
export const allocationTotalSchema = z
    .number()
    .refine((total) => Math.abs(total - 100) < 0.01, "Must total 100%");

export const budgetEditorSchema = z.object({
    totalPercentage: allocationTotalSchema,
    grossSalary: positiveNumberText("Enter a salary"),
    /** Percent; blank reads as 0. */
    cpfRate: z
        .string()
        .transform((s) => Number(s || 0))
        .pipe(
            z
                .number({ error: "CPF rate is 0-100%" })
                .min(0, "CPF rate is 0-100%")
                .max(100, "CPF rate is 0-100%"),
        ),
});

export const budgetCategoryNameSchema = z
    .string()
    .trim()
    .min(1, "Please enter a category name.");
