/**
 * What just happened, over the sheet's header, with Undo when it can be, and
 * Update when a recurring item costs something else now.
 */

import { AnimatePresence, m } from "motion/react";
import { pop } from "../../lib/motion";
import { CurrencyText } from "../ui/CurrencyText";

export interface SortToastMessage {
    key: number;
    text: string;
    /** Shown after the text, and hidden in privacy mode. */
    amount?: string;
    /** The item's price before and after this charge. */
    price?: { was: number; now: number; onUpdate: () => void };
    /** One more thing to do about it; the text then wraps to stay whole. */
    action?: { label: string; onAction: () => void };
    canUndo: boolean;
}

const ACTION =
    "min-h-11 shrink-0 cursor-pointer px-1.5 font-bold underline underline-offset-4";

export function SortToast({
    message,
    onUndo,
}: {
    message: SortToastMessage | null;
    onUndo: () => void;
}) {
    return (
        <div
            role="status"
            className="pointer-events-none absolute top-5 right-15 left-3 z-30 sm:top-3"
        >
            <AnimatePresence>
                {message && (
                    <m.div
                        key={message.key}
                        {...pop}
                        className="pointer-events-auto absolute inset-x-0 top-0 flex min-h-12 items-center gap-1 rounded-2xl bg-(--text-ink) pr-1 pl-3 text-sm font-semibold text-(--bg-card) shadow-dock"
                    >
                        <span className="min-w-0 flex-1 py-1.5">
                            <span
                                className={`block ${message.action ? "leading-tight wrap-break-word" : "truncate"}`}
                            >
                                {message.text}
                                {message.amount && (
                                    <>
                                        {" "}
                                        <CurrencyText
                                            formatted={message.amount}
                                        />
                                    </>
                                )}
                            </span>
                            {message.price && (
                                <span className="block text-xs font-medium">
                                    <span className="whitespace-nowrap">
                                        Now{" "}
                                        <CurrencyText
                                            amount={message.price.now}
                                        />
                                        ,
                                    </span>{" "}
                                    <span className="whitespace-nowrap">
                                        was{" "}
                                        <CurrencyText
                                            amount={message.price.was}
                                        />
                                    </span>
                                </span>
                            )}
                        </span>
                        {message.price && (
                            <button
                                type="button"
                                onClick={message.price.onUpdate}
                                className={ACTION}
                            >
                                Update
                            </button>
                        )}
                        {message.action && (
                            <button
                                type="button"
                                onClick={message.action.onAction}
                                className={ACTION}
                            >
                                {message.action.label}
                            </button>
                        )}
                        {message.canUndo && (
                            <button
                                type="button"
                                onClick={onUndo}
                                className={ACTION}
                            >
                                Undo
                            </button>
                        )}
                    </m.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default SortToast;
