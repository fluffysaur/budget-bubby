/**
 * BonusAllocationCollapsible Component
 * Notion-inspired collapsible helper that calculates how a Gross Bonus
 * is split after 20% Employee CPF into:
 * - Tithing (10%)
 * - Goals (40%)
 * - Savings (10%)
 * - Investments (20%)
 * - Lifestyle (20%)
 */

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { formatSGD } from "../../lib/currency";
import { calculateBonusAllocation } from "../../lib/financialFormulas";
import { CollapsibleSection } from "../ui/CollapsibleSection";
import { CurrencyText } from "../ui/CurrencyText";
import { CurrencyInput } from "../ui/CurrencyInput";

export interface BonusAllocationCollapsibleProps {
    initialGrossBonus?: number;
    cpfRate?: number;
    defaultOpen?: boolean;
    className?: string;
}

export function BonusAllocationCollapsible({
    initialGrossBonus = 2000,
    cpfRate = 0.2,
    defaultOpen = false,
    className = "",
}: BonusAllocationCollapsibleProps) {
    const [grossInput, setGrossInput] = useState<string>(
        String(initialGrossBonus),
    );
    const numericGross = Math.max(0, parseFloat(grossInput) || 0);
    const result = calculateBonusAllocation(numericGross, cpfRate);

    return (
        <CollapsibleSection
            title="Bonus Splitter"
            subtitle={`Net ${formatSGD(result.afterCpf)}`}
            icon={<Sparkles className="h-5 w-5 text-amber-500" />}
            defaultOpen={defaultOpen}
            className={className}
        >
            <div className="space-y-4">
                {/* Top Row: Gross Bonus Input -> CPF -> After CPF */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl bg-(--bg-canvas) p-3">
                        <CurrencyInput
                            id="bonus-gross-input"
                            label="Gross"
                            value={grossInput}
                            onValueChange={setGrossInput}
                        />
                    </div>

                    <div className="rounded-xl bg-(--bg-canvas) p-3 flex flex-col justify-center">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                            CPF {Math.round(cpfRate * 100)}%
                        </span>
                        <span className="mt-1 font-num text-lg font-bold text-rose-600 dark:text-rose-400">
                            -<CurrencyText amount={result.cpfDeduction} />
                        </span>
                    </div>

                    <div className="rounded-xl bg-(--tone-ok-bg) p-3 flex flex-col justify-center">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-(--text-ink)">
                            Take-Home
                        </span>
                        <span className="mt-1 text-(--tone-ok-text)">
                            <CurrencyText amount={result.afterCpf} size="md" />
                        </span>
                    </div>
                </div>

                {/* 5 Allocation Buckets */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {result.allocations.map((bucket) => (
                        <div
                            key={bucket.name}
                            className="rounded-xl bg-(--bg-canvas) p-3 flex flex-col justify-between"
                        >
                            <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-semibold text-(--text-ink)">
                                    {bucket.name}
                                </span>
                                <span
                                    className="rounded-full px-1.5 py-0.5 text-2xs font-extrabold text-white"
                                    style={{ backgroundColor: bucket.color }}
                                >
                                    {Math.round(bucket.percentage * 100)}%
                                </span>
                            </div>
                            <span className="mt-2 text-(--text-ink)">
                                <CurrencyText
                                    amount={bucket.amount}
                                    size="md"
                                />
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </CollapsibleSection>
    );
}

export default BonusAllocationCollapsible;
