/** What just happened, over the sheet's header, with Undo when it can be. */

import { AnimatePresence, m } from "motion/react";
import { pop } from "../../lib/motion";
import { CurrencyText } from "../ui/CurrencyText";

export interface SortToastMessage {
    key: number;
    text: string;
    /** Shown after the text, and hidden in privacy mode. */
    amount?: string;
    canUndo: boolean;
}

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
                        className="pointer-events-auto absolute inset-x-0 top-0 flex min-h-12 items-center gap-2 rounded-2xl border-2 border-(--border-ink) bg-(--text-ink) pr-1.5 pl-3.5 text-sm font-bold text-(--bg-card) shadow-cute-sm"
                    >
                        <span className="min-w-0 flex-1 truncate">
                            {message.text}
                            {message.amount && (
                                <>
                                    {" "}
                                    <CurrencyText formatted={message.amount} />
                                </>
                            )}
                        </span>
                        {message.canUndo && (
                            <button
                                type="button"
                                onClick={onUndo}
                                className="min-h-11 shrink-0 cursor-pointer px-3 font-extrabold underline underline-offset-4"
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
