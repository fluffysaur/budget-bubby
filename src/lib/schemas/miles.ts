import { z } from "zod";
import { requiredText } from "./shared";

/** Text read with Number(): blank reads as 0. Must be finite and 0 or more. */
function blankAsZeroText(message: string) {
    return z
        .string()
        .transform((s) => Number(s || 0))
        .pipe(z.number({ error: message }).min(0, message));
}

export const milesPoolFormSchema = z.object({
    name: requiredText("Enter a pool name."),
    ownerId: z.string().min(1, "Select a household member."),
    balance: blankAsZeroText("Balance must be 0 or greater.").pipe(
        z.number().int("Balance must be a whole number."),
    ),
    /** null when the pool never expires or nothing is typed. */
    expiringPoints: z
        .string()
        .nullable()
        .transform((s) => (s === null || s.trim() === "" ? null : Number(s)))
        .pipe(
            z
                .number({ error: "Expiring points must be 0 or greater." })
                .min(0, "Expiring points must be 0 or greater.")
                .int("Expiring points must be a whole number.")
                .nullable(),
        ),
});

export const milesGoalFormSchema = z.object({
    name: requiredText("Enter a goal title."),
    targetMiles: z
        .string()
        .transform((s) => Number(s))
        .pipe(
            z
                .number({ error: "Target miles must be greater than 0." })
                .positive("Target miles must be greater than 0."),
        ),
});

/** Log transfer: the pool/airline/block checks stay in the modal (they need live data). */
export const milesTransferSchema = z.object({
    milesReceived: z
        .number()
        .positive("Miles received must be greater than 0."),
    fee: blankAsZeroText("Transfer fee must be 0 or greater."),
});
