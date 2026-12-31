/**
 * ShareEditor: one person's share of one category, as the exact S$ box, the
 * 5% slider and what is left in Buffer. Used by the spend and set-aside sheets.
 */

import type { ReactNode } from "react";
import type { PlanEditor } from "../../hooks/usePlanEditors";
import { formatShare } from "../../lib/shareSteps";
import { Button } from "../ui/Button";
import { CurrencyInput } from "../ui/CurrencyInput";
import { CurrencyText } from "../ui/CurrencyText";
import { ShareSlider } from "../ui/ShareSlider";

export interface ShareEditorProps {
    editor: PlanEditor;
    /** Left of the S$ box: whose it is, or what it is. */
    heading: ReactNode;
    /** Names the controls: "Amount", "Alex's amount". */
    label: string;
    tint?: string;
    disabled?: boolean;
    onText: (text: string) => void;
    onPercent: (percent: number) => void;
    /** Opens the full editor, offered once Buffer is empty. */
    onMoveFromAnother?: () => void;
}

export function ShareEditor({
    editor,
    heading,
    label,
    tint,
    disabled = false,
    onText,
    onPercent,
    onMoveFromAnother,
}: ShareEditorProps) {
    const { change, amount, percent, isTooHigh } = editor;
    return (
        <div
            data-testid={`allocation-editor-${editor.member.id}`}
            data-keypad-row
            className="space-y-3 rounded-[22px] border border-(--border-slab) bg-(--bg-card) p-3 shadow-slab"
        >
            <div className="flex items-center gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-(--text-ink)">
                    {heading}
                </div>
                <div className="w-32 shrink-0">
                    <CurrencyInput
                        aria-label={label}
                        data-keypad-title="Exact amount"
                        sizeVariant="sm"
                        value={editor.text}
                        disabled={disabled}
                        aria-invalid={isTooHigh}
                        onValueChange={onText}
                    />
                </div>
            </div>
            <ShareSlider
                label={`${label} share`}
                value={percent}
                limit={change.maxFraction * 100}
                tint={tint}
                disabled={disabled}
                onValueChange={onPercent}
            />
            <div
                aria-live="polite"
                className="flex items-baseline justify-between gap-3 text-sm text-(--text-muted)"
            >
                <span>Buffer</span>
                <span
                    className={`font-semibold ${isTooHigh ? "text-(--tone-over-text)" : "text-(--text-ink)"}`}
                >
                    {isTooHigh ? (
                        <>
                            <CurrencyText amount={amount - change.max} /> short
                        </>
                    ) : (
                        <>
                            <span className="font-num font-bold">
                                {formatShare(change.bufferFraction * 100)}
                            </span>{" "}
                            <CurrencyText
                                className="text-xs"
                                amount={change.buffer}
                                tone="muted"
                            />
                        </>
                    )}
                </span>
            </div>
            {onMoveFromAnother && amount >= change.max && (
                <Button
                    variant="ghost"
                    size="sm"
                    className="-ml-3 min-h-11 text-(--text-ink) underline"
                    onClick={onMoveFromAnother}
                >
                    Move from another category
                </Button>
            )}
        </div>
    );
}

export default ShareEditor;
