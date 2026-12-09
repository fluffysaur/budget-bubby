import { z } from "zod";

/**
 * Bonus details step. Gross starts at 0, so a missing gross blocks Next
 * without a message: `bonusDetailsHint` hides that one issue.
 */
export const bonusDetailsSchema = z
    .object({
        recipientId: z.string().min(1, "Pick a recipient."),
        receivedOn: z.string().min(1, "Pick the date received."),
        gross: z.number().positive("Enter the gross amount."),
        cpf: z.number(),
    })
    .superRefine((d, ctx) => {
        if (d.cpf > d.gross) {
            ctx.addIssue({
                code: "custom",
                path: ["cpf"],
                message: "CPF can't exceed gross.",
            });
        }
    });

/** The message shown under the details step, or null. */
export function bonusDetailsHint(error: z.ZodError | undefined): string | null {
    const first = error?.issues[0];
    if (!first || first.path[0] === "gross") return null;
    return first.message;
}
