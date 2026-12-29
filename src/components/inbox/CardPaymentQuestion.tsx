/**
 * "Paying a card?": asked when a captured spend looks like a credit card bill
 * payment. On a card it takes the place of the categories; in the list only
 * the two answers show, under the row.
 */

import { m } from "motion/react";
import {
    cardPaymentReason,
    type CardPaymentHint,
} from "../../lib/capture/cardPaymentHint";
import { prefersReducedMotion } from "../../lib/motion";
import type { InboxItemKind } from "../../types/finance";
import { Button } from "../ui/Button";

const SHAKE = { x: [0, 12, -8, 5, 0] };

export function KindAnswers({
    name,
    onAnswer,
}: {
    /** Told apart by screen readers when several are listed. */
    name: string;
    onAnswer: (kind: InboxItemKind) => void;
}) {
    return (
        <div
            role="group"
            aria-label={`Paying a card? ${name}`}
            className="grid grid-cols-2 gap-2"
        >
            <Button
                variant="primary"
                className="min-h-11 px-2 text-sm"
                onClick={() => onAnswer("card_payment")}
            >
                Card payment
            </Button>
            <Button
                variant="secondary"
                className="min-h-11 px-2 text-sm"
                onClick={() => onAnswer("expense")}
            >
                A spend
            </Button>
        </div>
    );
}

export function CardPaymentQuestion({
    hint,
    name,
    asking,
    onAnswer,
}: {
    hint: CardPaymentHint;
    name: string;
    /** A save was tried without an answer: point at it. */
    asking: boolean;
    onAnswer: (kind: InboxItemKind) => void;
}) {
    return (
        <m.div
            key={asking ? "ask" : "rest"}
            initial={false}
            animate={asking && !prefersReducedMotion() ? SHAKE : { x: 0 }}
            transition={{ duration: 0.36 }}
            className="space-y-2 rounded-2xl border-2 border-(--border-ink) bg-(--pastel-butter-light) p-3 text-(--text-ink)"
        >
            <div>
                <h4 className="text-base font-extrabold">Paying a card?</h4>
                <p className="text-sm font-medium wrap-break-word">
                    {cardPaymentReason(hint)}
                </p>
                {asking && (
                    <p role="status" className="text-sm font-black">
                        Pick one to save
                    </p>
                )}
            </div>
            <KindAnswers name={name} onAnswer={onAnswer} />
        </m.div>
    );
}
