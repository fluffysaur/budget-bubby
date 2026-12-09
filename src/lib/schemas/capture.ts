/**
 * capture-expense request body. Lenient by design: a bad optional field
 * reads as absent (`.catch`), so one odd field never drops a capture.
 *
 * Fields whose wrong type must still be reported (amount -> invalid_amount,
 * merchant -> invalid_merchant) or that have their own checks (times, card,
 * source) stay `unknown` and go through the existing helpers in
 * src/server/captureExpense.ts.
 */

import { z } from "zod";

const alertText = z.string().trim().catch("");

export const captureBodySchema = z.looseObject({
    raw_text: alertText,
    title: alertText,
    sender: alertText,
    app: alertText,
    currency: z.string().nullable().catch(null),
    amount: z.unknown().optional(),
    merchant: z.unknown().optional(),
    occurred_at: z.unknown().optional(),
    timestamp: z.unknown().optional(),
    source: z.unknown().optional(),
    card: z.unknown().optional(),
});

export type CaptureBody = z.output<typeof captureBodySchema>;

/** send-reminders: `{ dryRun?: boolean }`; anything else is a normal run. */
export const sendRemindersBodySchema = z
    .object({ dryRun: z.boolean().catch(false) })
    .catch({ dryRun: false });
