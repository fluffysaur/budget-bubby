/** A goal's one figure: the amount and what it counts. */

import { formatSGD, formatSGDTarget } from "../../lib/currency";
import type { GoalFigure } from "../../lib/goalFigure";
import { CurrencyText, type CurrencySize } from "../ui/CurrencyText";

export function GoalFigureText({
    figure,
    size = "lg",
}: {
    figure: GoalFigure;
    size?: CurrencySize;
}) {
    return (
        <p
            data-testid="goal-figure"
            className="flex flex-wrap items-baseline gap-x-1.5 text-xs font-medium text-(--text-muted)"
        >
            <CurrencyText
                formatted={
                    figure.label === "target"
                        ? formatSGDTarget(figure.amount)
                        : formatSGD(figure.amount)
                }
                size={size}
                tone={figure.label === "over" ? "negative" : "default"}
            />{" "}
            <span>{figure.label}</span>
        </p>
    );
}
