import { useCallback, useState } from "react";
import type { z } from "zod";
import { feedback } from "../lib/delight/feedback";
import { toFieldErrors, type FieldErrors } from "../lib/schemas/issues";

export interface FieldErrorsState {
    /** One message per field, set by the last failed submit. */
    errors: FieldErrors;
    /**
     * First message for a key the form has no inline spot for (root issues,
     * chip pickers). Show it in the form's `Alert`.
     */
    formError: string | null;
    /** Store a failed parse and focus the first invalid field in `form`. */
    report: (error: z.ZodError, form?: HTMLFormElement | null) => void;
    /** Drop the errors for fields the user just edited. */
    clear: (...fields: string[]) => void;
    reset: () => void;
}

/**
 * Per-field validation errors for a form backed by a Zod schema. Errors show
 * only after a submit attempt, and each one clears as its field is edited.
 *
 * `inlineFields` lists the schema keys the form renders an inline error for;
 * any other key falls through to `formError`.
 */
export function useFieldErrors(
    inlineFields: readonly string[],
): FieldErrorsState {
    const [errors, setErrors] = useState<FieldErrors>({});

    const report = useCallback(
        (error: z.ZodError, form?: HTMLFormElement | null) => {
            setErrors(toFieldErrors(error));
            feedback.routine("error");
            if (!form) return;
            requestAnimationFrame(() => {
                const invalid = form.querySelector<HTMLElement>(
                    '[aria-invalid="true"]',
                );
                invalid?.focus();
            });
        },
        [],
    );

    const clear = useCallback((...fields: string[]) => {
        setErrors((prev) => {
            if (!fields.some((f) => f in prev)) return prev;
            const next = { ...prev };
            for (const f of fields) delete next[f];
            return next;
        });
    }, []);

    const reset = useCallback(() => setErrors({}), []);

    const formKey = Object.keys(errors).find((k) => !inlineFields.includes(k));
    const formError = formKey ? errors[formKey] : null;

    return { errors, formError, report, clear, reset };
}
