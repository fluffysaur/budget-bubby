import { useState } from "react";
import { X } from "lucide-react";
import { Input } from "../../ui/Input";
import { Select } from "../../ui/dropdown";
import { FxRateInput } from "../FxRateField";
import { SUPPORTED_CURRENCIES } from "../../../lib/currencyConverter";
import { sanitizeAmount } from "../../../lib/bulkAddRows";
import { normalizeExpenseTag } from "../../../lib/expenseFormDraft";
import type {
    BulkAction,
    BulkRow,
    RateOverrides,
} from "../../../lib/bulkAddRows";

const CURRENCY_OPTIONS = SUPPORTED_CURRENCIES.map((c) => ({
    value: c.code,
    label: c.code,
}));

interface RowDetailsProps {
    row: BulkRow;
    index: number;
    rateOverrides: RateOverrides;
    dispatch: React.Dispatch<BulkAction>;
    disabled?: boolean;
    /** Two columns on desktop, one list on phones. */
    columns?: 1 | 2;
}

function DetailLine({
    label,
    htmlFor,
    bordered = true,
    children,
}: {
    label: string;
    htmlFor?: string;
    /** Off when the line has content (tag chips) below it. */
    bordered?: boolean;
    children: React.ReactNode;
}) {
    return (
        <div
            className={`flex min-h-14 items-center justify-between gap-3 ${
                bordered ? "border-b border-(--border-subtle) py-1.5" : ""
            }`}
        >
            <label
                htmlFor={htmlFor}
                className="shrink-0 text-sm font-bold text-(--text-muted)"
            >
                {label}
            </label>
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                {children}
            </div>
        </div>
    );
}

/** Time, split, currency and tags for one row, as label + value lines. */
export function RowDetails({
    row,
    index,
    rateOverrides,
    dispatch,
    disabled,
    columns = 1,
}: RowDetailsProps) {
    const [tagDraft, setTagDraft] = useState("");
    const n = index + 1;
    const timeId = `bulk-time-${row.id}`;
    const tagId = `bulk-tag-${row.id}`;

    const update = (patch: Partial<BulkRow>) =>
        dispatch({ type: "updateRow", id: row.id, patch });

    const addTag = () => {
        const clean = normalizeExpenseTag(tagDraft);
        setTagDraft("");
        if (!clean) return;
        const exists = row.tags.some(
            (t) => normalizeExpenseTag(t).toLowerCase() === clean.toLowerCase(),
        );
        if (!exists) update({ tags: [...row.tags, clean] });
    };

    return (
        <div
            className={
                columns === 2 ? "grid grid-cols-2 gap-x-6" : "flex flex-col"
            }
        >
            <DetailLine label="Time" htmlFor={timeId}>
                <Input
                    id={timeId}
                    type="time"
                    aria-label={`Time for row ${n}`}
                    sizeVariant="sm"
                    disabled={disabled}
                    value={row.time ?? ""}
                    containerClassName="w-36"
                    className="min-h-11"
                    onChange={(e) =>
                        update({
                            time: e.target.value || null,
                            timeTouched: true,
                        })
                    }
                />
            </DetailLine>

            <DetailLine label="Split">
                <button
                    type="button"
                    disabled={disabled}
                    aria-pressed={row.isShared}
                    aria-label={`Split for row ${n}: ${row.isShared ? "50/50" : "Solo"}`}
                    onClick={() => update({ isShared: !row.isShared })}
                    className={`min-h-11 shrink-0 rounded-xl border-2 px-3 text-sm font-bold text-(--text-ink) active:translate-x-0.5 active:translate-y-0.5 ${
                        row.isShared
                            ? "border-(--border-ink) bg-(--pastel-mint-light) shadow-cute-sm"
                            : "border-(--border-subtle) bg-(--bg-card)"
                    }`}
                >
                    {row.isShared ? "50/50" : "Solo"}
                </button>
            </DetailLine>

            <DetailLine label="Currency">
                <Select
                    aria-label={`Currency for row ${n}`}
                    value={row.currency}
                    disabled={disabled}
                    options={CURRENCY_OPTIONS}
                    sizeVariant="sm"
                    containerClassName="w-36"
                    className="min-h-11"
                    onValueChange={(v) =>
                        update({
                            currency: v,
                            amount: sanitizeAmount(row.amount, v),
                        })
                    }
                />
            </DetailLine>

            {row.currency !== "SGD" && (
                <DetailLine label="Rate">
                    <FxRateInput
                        currencyCode={row.currency}
                        customRate={rateOverrides[row.currency]}
                        onCustomRateChange={(rate) =>
                            dispatch({
                                type: "setRate",
                                currency: row.currency,
                                rate,
                            })
                        }
                    />
                </DetailLine>
            )}

            <div className="min-w-0 border-b border-(--border-subtle) py-1.5">
                <DetailLine label="Tags" htmlFor={tagId} bordered={false}>
                    <Input
                        id={tagId}
                        aria-label={`Add tag for row ${n}`}
                        placeholder="Add tag"
                        enterKeyHint="done"
                        autoComplete="off"
                        sizeVariant="sm"
                        disabled={disabled}
                        value={tagDraft}
                        containerClassName="w-36"
                        className="min-h-11"
                        onChange={(e) => setTagDraft(e.target.value)}
                        onBlur={addTag}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === ",") {
                                e.preventDefault();
                                e.stopPropagation();
                                addTag();
                            }
                        }}
                    />
                </DetailLine>
                {row.tags.length > 0 && (
                    <ul className="flex flex-wrap justify-end gap-1.5 pb-1">
                        {row.tags.map((tag) => (
                            <li key={tag} className="min-w-0">
                                <button
                                    type="button"
                                    aria-label={`Remove tag ${tag}`}
                                    onClick={() =>
                                        update({
                                            tags: row.tags.filter(
                                                (t) => t !== tag,
                                            ),
                                        })
                                    }
                                    className="flex min-h-8 max-w-full items-center gap-1 rounded-lg border-2 border-(--border-ink) bg-(--pastel-lilac-light) px-2 text-xs font-bold text-(--text-ink)"
                                >
                                    <span className="min-w-0 truncate">
                                        #{normalizeExpenseTag(tag)}
                                    </span>
                                    <X
                                        className="h-3 w-3 shrink-0"
                                        strokeWidth={3}
                                    />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
