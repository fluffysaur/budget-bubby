import { z } from "zod";

export const PIGGY_NAME_MAX = 40;

/** Text read with Number(), above 0. */
function amountAboveZero(message: string) {
    return z
        .string()
        .transform((s) => Number(s))
        .pipe(z.number({ error: message }).positive(message));
}

/** `hasOwner` is false only for a new personal piggy with no signed-in member. */
export const piggyFormSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, "Enter a name up to 40 characters.")
        .max(PIGGY_NAME_MAX, "Enter a name up to 40 characters."),
    target: amountAboveZero("Target amount must be above $0."),
    hasOwner: z.literal(true, {
        error: "Switch to Shared or sign in as a member.",
    }),
});

export const dropCoinSchema = amountAboveZero("Enter an amount above $0.");
