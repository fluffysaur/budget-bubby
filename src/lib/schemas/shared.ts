/**
 * Reusable schema pieces for form fields. Form state holds raw strings, so
 * these parse text into numbers. Never use z.coerce.number(): it turns "" into 0.
 */

import { z } from "zod";

/** Required text, trimmed. */
export function requiredText(message: string) {
    return z.string().trim().min(1, message);
}

/** Text parsed with parseFloat. Fails with `message` when not a finite number. */
export function numberText(message: string) {
    return z
        .string()
        .transform((s) => parseFloat(s))
        .pipe(z.number({ error: message }));
}

/** Text holding a number above 0. */
export function positiveNumberText(message: string) {
    return z
        .string()
        .transform((s) => parseFloat(s))
        .pipe(z.number({ error: message }).positive(message));
}

/** Text holding a number of 0 or more. */
export function nonNegativeNumberText(message: string) {
    return z
        .string()
        .transform((s) => parseFloat(s))
        .pipe(z.number({ error: message }).min(0, message));
}

/** Whole day of month, 1-31. */
export function dayOfMonth(message: string) {
    return z.number({ error: message }).int(message).min(1, message).max(31, message);
}

/** Calendar date as YYYY-MM-DD. */
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
