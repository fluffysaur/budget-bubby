import { z } from "zod";
import { positiveNumberText, requiredText } from "./shared";

const DUE_DAY_RANGE = "Due day must be between 1 and 31.";

/** Add/Edit Recurring form. `startDate` is the effective one (goal-linked or typed). */
export const recurringFormSchema = z
    .object({
        name: requiredText("Name is required."),
        amount: positiveNumberText("Valid amount is required."),
        frequency: z.enum(["annually", "monthly"]),
        dueDay: z
            .string()
            .trim()
            .transform((s, ctx) => {
                if (!s) return null;
                const day = Number(s);
                if (!Number.isInteger(day) || day < 1 || day > 31) {
                    ctx.addIssue({ code: "custom", message: DUE_DAY_RANGE });
                    return z.NEVER;
                }
                return day;
            }),
        startDate: z.string(),
        endDate: z.string(),
    })
    .superRefine((form, ctx) => {
        if (form.frequency === "monthly" && form.dueDay === null) {
            ctx.addIssue({
                code: "custom",
                path: ["dueDay"],
                message: "Due day is required for monthly items.",
            });
        }
        if (form.startDate && form.endDate && form.endDate < form.startDate) {
            ctx.addIssue({
                code: "custom",
                path: ["endDate"],
                message: "End date must be on or after start date.",
            });
        }
    });

export type RecurringFormInput = z.input<typeof recurringFormSchema>;
