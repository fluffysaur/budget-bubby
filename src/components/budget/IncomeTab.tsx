/**
 * IncomeTab: gross + CPF inputs and the read-only income waterfall
 * (Gross, CPF, Taxes, Insurance, Disposable) of the Edit Budget modal.
 */

import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { CurrencyInput } from "../ui/CurrencyInput";
import { CurrencyText } from "../ui/CurrencyText";
import { Input } from "../ui/Input";

export interface IncomeTabProps {
    grossSalary: string;
    cpfRate: string;
    onGrossChange: (value: string) => void;
    onCpfRateChange: (value: string) => void;
    grossError?: string;
    cpfRateError?: string;
    cpfDeduction: number;
    taxes: number;
    insurance: number;
    disposable: number;
    gross: number;
    onManageRecurring: () => void;
}

function WaterfallRow({
    label,
    amount,
    sign,
    emphasis = false,
    testId,
    note,
}: {
    label: string;
    amount: number;
    sign?: "minus" | "equals";
    emphasis?: boolean;
    testId?: string;
    note?: ReactNode;
}) {
    return (
        <div
            data-testid={testId}
            className={`flex min-h-11 items-center gap-2 px-3 py-2 ${
                emphasis ? "bg-(--pastel-mint-light)" : ""
            }`}
        >
            <span
                aria-hidden="true"
                className="w-3 shrink-0 text-center text-xs font-bold text-(--text-muted)"
            >
                {sign === "minus" ? "−" : sign === "equals" ? "=" : ""}
            </span>
            <span
                className={`min-w-0 flex-1 text-xs text-(--text-ink) ${
                    emphasis ? "font-black" : "font-bold"
                }`}
            >
                {label}
                {note && (
                    <span className="ml-1.5 font-semibold text-(--text-muted)">
                        {note}
                    </span>
                )}
            </span>
            <span
                className={`shrink-0 text-(--text-ink) ${
                    emphasis ? "font-black" : ""
                }`}
            >
                <CurrencyText amount={amount} size="md" />
            </span>
        </div>
    );
}

export function IncomeTab({
    grossSalary,
    cpfRate,
    onGrossChange,
    onCpfRateChange,
    grossError,
    cpfRateError,
    cpfDeduction,
    taxes,
    insurance,
    disposable,
    gross,
    onManageRecurring,
}: IncomeTabProps) {
    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
                <CurrencyInput
                    id="gross-salary-input"
                    label="Gross"
                    step="any"
                    min="0"
                    required
                    value={grossSalary}
                    onChange={(e) => onGrossChange(e.target.value)}
                    aria-label="Gross Salary"
                    placeholder=""
                    error={grossError}
                />

                <Input
                    id="cpf-rate-input"
                    label="CPF Rate"
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    required
                    value={cpfRate}
                    onChange={(e) => onCpfRateChange(e.target.value)}
                    aria-label="CPF Employee Rate"
                    error={cpfRateError}
                    rightElement={
                        <span className="text-xs font-bold text-(--text-muted)">
                            %
                        </span>
                    }
                />
            </div>

            <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                        Fixed deductions
                    </h3>
                    <button
                        type="button"
                        data-testid="manage-recurring-link"
                        onClick={onManageRecurring}
                        className="relative after:absolute after:-inset-2 after:content-[''] inline-flex items-center gap-1 text-[11px] font-bold text-(--text-muted) hover:text-(--text-ink) hover:underline transition-colors cursor-pointer"
                    >
                        <span>Manage in Recurring</span>
                        <ArrowUpRight className="h-3 w-3" />
                    </button>
                </div>

                <div className="divide-y divide-(--border-subtle) overflow-hidden rounded-2xl border-2 border-(--border-ink) bg-(--bg-card)">
                    <WaterfallRow label="Gross" amount={gross} />
                    <WaterfallRow
                        label="CPF"
                        sign="minus"
                        amount={cpfDeduction}
                        note={`${parseFloat((parseFloat(cpfRate) || 0).toFixed(2))}%`}
                    />
                    <WaterfallRow
                        label="Taxes"
                        sign="minus"
                        amount={taxes}
                        testId="readonly-monthly-taxes"
                    />
                    <WaterfallRow
                        label="Insurance"
                        sign="minus"
                        amount={insurance}
                        testId="readonly-monthly-insurance"
                    />
                    <WaterfallRow
                        label="Disposable"
                        sign="equals"
                        amount={disposable}
                        emphasis
                        testId="waterfall-disposable"
                    />
                </div>
            </div>
        </div>
    );
}
