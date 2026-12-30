/**
 * BudgetInsights: a small card linking to the month's deeper views. Each row
 * opens a sheet, and the view loads only then.
 */

import { useState, type ReactNode } from "react";
import {
    ArrowDownWideNarrow,
    ChevronRight,
    PiggyBank,
    Sparkles,
    type LucideIcon,
} from "lucide-react";
import { Card } from "../ui/Card";
import { DetailSheet } from "../ui/DetailSheet";
import { StickerIcon } from "../ui/stickers/StickerIcon";

export interface BudgetInsightsProps {
    /** Subtitle of each sheet, e.g. "Oct 2026". */
    monthLabel: string;
    surplus: ReactNode;
    /** Left out when there is no Savings category. */
    savings?: ReactNode;
    incomeFlow: ReactNode;
}

type InsightId = "surplus" | "savings" | "income";

interface Insight {
    id: InsightId;
    label: string;
    icon: LucideIcon;
    content: ReactNode;
}

export function BudgetInsights({
    monthLabel,
    surplus,
    savings,
    incomeFlow,
}: BudgetInsightsProps) {
    const [openId, setOpenId] = useState<InsightId | null>(null);
    const all: Insight[] = [
        {
            id: "surplus",
            label: "Surplus",
            icon: Sparkles,
            content: surplus,
        },
        {
            id: "savings",
            label: "Savings",
            icon: PiggyBank,
            content: savings,
        },
        {
            id: "income",
            label: "Income Flow",
            icon: ArrowDownWideNarrow,
            content: incomeFlow,
        },
    ];
    const insights = all.filter((i) => Boolean(i.content));

    return (
        <section aria-label="Insights" className="space-y-3">
            <h2 className="section-title">Insights</h2>
            <Card padding="none" className="px-3.5">
                <ul className="divide-y divide-(--border-subtle)">
                    {insights.map(({ id, label, icon }) => (
                        <li key={id}>
                            <button
                                type="button"
                                aria-haspopup="dialog"
                                onClick={() => setOpenId(id)}
                                className="flex min-h-14 w-full cursor-pointer items-center gap-3 text-left text-(--text-ink) transition-press active:scale-[0.99]"
                            >
                                <span
                                    aria-hidden="true"
                                    className="flex w-9 shrink-0 items-center justify-center"
                                >
                                    <StickerIcon icon={icon} />
                                </span>
                                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                                    {label}
                                </span>
                                <ChevronRight
                                    aria-hidden="true"
                                    className="h-4 w-4 shrink-0 text-(--text-muted)"
                                    strokeWidth={2.5}
                                />
                            </button>
                        </li>
                    ))}
                </ul>
            </Card>
            {insights.map(({ id, label, icon, content }) => (
                <DetailSheet
                    key={id}
                    isOpen={openId === id}
                    onClose={() => setOpenId(null)}
                    title={label}
                    subtitle={monthLabel}
                    icon={<StickerIcon icon={icon} />}
                    iconBgColor="bg-transparent"
                    data-testid={`insight-sheet-${id}`}
                >
                    {content}
                </DetailSheet>
            ))}
        </section>
    );
}

export default BudgetInsights;
