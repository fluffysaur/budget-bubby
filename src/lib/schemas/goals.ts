import { z } from "zod";
import { MAX_HAIRCUT_WINDOW_MONTHS } from "../roadmap/goalSettings";
import { requiredText } from "./shared";

/** Add/Edit Goal form. A buffer goal's target comes from logged spending. */
export function makeGoalFormSchema(ctx: { isBuffer: boolean }) {
    const targetMessage = ctx.isBuffer
        ? "Log spending to size it"
        : "Target must exceed 0";
    return z.object({
        title: requiredText("Add a title"),
        target: z.number({ error: targetMessage }).positive(targetMessage),
        targetDate: z
            .string()
            .min(1, "Please select a target completion date"),
    });
}

const DISCOUNT_MESSAGE = "Discount is 0–100%";
const WINDOW_MESSAGE = `Window is 0–${MAX_HAIRCUT_WINDOW_MONTHS} months`;

/** Roadmap investment haircut: a percent discount over a window of months. */
export const haircutFormSchema = z.object({
    pct: z
        .string()
        .transform((s) => Number(s))
        .pipe(
            z
                .number({ error: DISCOUNT_MESSAGE })
                .min(0, DISCOUNT_MESSAGE)
                .max(100, DISCOUNT_MESSAGE),
        ),
    months: z
        .string()
        .transform((s) => Number(s))
        .pipe(
            z
                .number({ error: WINDOW_MESSAGE })
                .int(WINDOW_MESSAGE)
                .min(0, WINDOW_MESSAGE)
                .max(MAX_HAIRCUT_WINDOW_MONTHS, WINDOW_MESSAGE),
        ),
});
