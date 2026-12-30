/**
 * CreditCardHero: what is still unpaid on the statements on screen, with the
 * billed and paid totals underneath.
 */

import { formatSGD } from "../../lib/currency";
import { useMoneyMask } from "../../hooks/useMoneyMask";
import { Badge } from "../ui/Badge";
import { CurrencyText } from "../ui/CurrencyText";
import { MetaFigure, MetaList } from "../ui/MetaList";
import { Skeleton } from "../ui/Skeleton";
import { StackedBar } from "../ui/StackedBar";

export interface CreditCardHeroProps {
    billed: number;
    paid: number;
    unpaid: number;
    cardCount: number;
    /** Which statements the figure covers. */
    label: string;
    loading?: boolean;
}

export function CreditCardHero({
    billed,
    paid,
    unpaid,
    cardCount,
    label,
    loading = false,
}: CreditCardHeroProps) {
    const mask = useMoneyMask();

    if (loading) {
        return (
            <div data-testid="credit-card-hero" className="px-0.5 py-1">
                <div aria-hidden="true">
                    <Skeleton className="h-[38px] w-48 max-w-full sm:h-[46px]" />
                    <Skeleton className="mt-0.5 h-5 w-32" />
                    <Skeleton className="mt-4 h-1.5 w-full rounded-full" />
                </div>
            </div>
        );
    }

    return (
        <div data-testid="credit-card-hero" className="px-0.5 py-1">
            <div className="flex items-center justify-between gap-3">
                <div
                    data-testid="credit-card-unpaid"
                    className="@container min-w-0 flex-1 text-(--text-ink)"
                >
                    <CurrencyText amount={unpaid} size="page" />
                </div>
                {billed > 0 && unpaid === 0 && (
                    <Badge variant="ok" className="shrink-0">
                        All paid
                    </Badge>
                )}
            </div>
            <p className="mt-0.5 text-sm font-medium text-(--text-muted)">
                {label}
            </p>
            {billed > 0 && (
                <div className="mt-4">
                    <StackedBar
                        size="xs"
                        ariaLabel={mask(
                            `Paid ${formatSGD(paid)}, Unpaid ${formatSGD(unpaid)}`,
                        )}
                        segments={[
                            {
                                id: "paid",
                                label: "Paid",
                                value: paid,
                                tooltip: mask(`Paid: ${formatSGD(paid)}`),
                                tone: "ok",
                            },
                            {
                                id: "unpaid",
                                label: "Unpaid",
                                value: unpaid,
                                tooltip: mask(`Unpaid: ${formatSGD(unpaid)}`),
                                tone: "near",
                            },
                        ]}
                    />
                </div>
            )}
            <MetaList
                className="mt-3 text-xs text-(--text-muted)"
                items={[
                    <>
                        Billed{" "}
                        <MetaFigure>
                            <CurrencyText amount={billed} />
                        </MetaFigure>
                    </>,
                    <>
                        Paid{" "}
                        <MetaFigure>
                            <CurrencyText amount={paid} />
                        </MetaFigure>
                    </>,
                    `${cardCount} card${cardCount === 1 ? "" : "s"}`,
                ]}
            />
        </div>
    );
}

export default CreditCardHero;
