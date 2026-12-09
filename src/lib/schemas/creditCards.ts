import { z } from "zod";
import { dayOfMonth, requiredText } from "./shared";

const DAY_MESSAGE = "Day must be 1-31";

/** A day typed into a number input: the value may be a number or text. */
const dayField = z
    .union([z.number(), z.string()])
    .transform((v) => (String(v).trim() === "" ? NaN : Number(v)))
    .pipe(dayOfMonth(DAY_MESSAGE));

export const creditCardFormSchema = z.object({
    name: requiredText("Please enter a card name"),
    bank: requiredText("Enter a bank"),
    last4: z
        .string()
        .refine(
            (s) => !s || (s.length === 4 && !isNaN(Number(s))),
            "Last 4 digits only",
        ),
    billingDay: dayField,
    dueDay: dayField,
    /** Optional: "" means no limit (null). */
    creditLimit: z.string().transform((s, ctx) => {
        if (!s) return null;
        const n = parseFloat(s);
        if (isNaN(n) || n < 0) {
            ctx.addIssue({
                code: "custom",
                message: "Please enter a valid credit limit",
            });
            return z.NEVER;
        }
        return n;
    }),
    ownerId: z.string().min(1, "Please select a cardholder."),
});

export type CreditCardFormInput = z.input<typeof creditCardFormSchema>;
