/**
 * Helpers that turn a failed Zod parse into the messages forms show.
 * Pure: no React, importable from src/server/.
 */

import type { z } from "zod";

/** First message per top-level field. Root issues use the key "_form". */
export type FieldErrors = Record<string, string>;

/** The first issue's message: what the single-message modals show. */
export function firstIssue(error: z.ZodError): string {
    return error.issues[0]?.message ?? "Invalid input";
}

/** One message per field (the first issue found for it), keyed by path[0]. */
export function toFieldErrors(error: z.ZodError): FieldErrors {
    const errors: FieldErrors = {};
    for (const issue of error.issues) {
        const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
        if (!(key in errors)) errors[key] = issue.message;
    }
    return errors;
}
