import { z } from "zod";
import { nonNegativeNumberText, numberText, requiredText } from "./shared";

/**
 * Add Account form. `originChosen` is false only when the form asks where
 * the money is from and nothing is picked yet.
 */
export const addAccountFormSchema = z.object({
    name: requiredText("Please provide an account name."),
    balance: numberText("Please enter a valid numeric starting balance."),
    originChosen: z.literal(true, {
        error: "Please choose where this money is from.",
    }),
    ownerId: z.string().min(1, "Please select an account owner."),
});

export const editAccountFormSchema = z.object({
    name: requiredText("Account name is required."),
});

/** A balance typed as text; negatives are allowed (loans, cards). */
export const balanceTextSchema = numberText(
    "Please enter a valid numeric balance",
);

export const snapshotEditSchema = z.object({
    balance: numberText("Enter a valid balance"),
    date: z.string().min(1, "Pick a date"),
});

/** Mark Card Paid: 0 means no spend this cycle. */
export const statementAmountSchema = nonNegativeNumberText("Enter an amount");
