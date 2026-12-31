/** A short toast above the tab bar for something just saved, with Undo. */

import { useEffect, useState, type ReactNode } from "react";
import { RotateCcw, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { fadeRise } from "../../lib/motion";
import { Button } from "./Button";
import { TruncatedText } from "./TruncatedText";

const TOAST_MS = 5000;

export interface UndoToastData {
    /** What Undo removes. */
    id: string;
    title: ReactNode;
    subtitle: string;
}

export interface UndoToastProps {
    toast: UndoToastData | null;
    onUndo: (id: string) => Promise<void>;
    /** Keep the reference stable: it restarts the timer. */
    onDismiss: () => void;
    "data-testid"?: string;
}

export function UndoToast({
    toast,
    onUndo,
    onDismiss,
    "data-testid": dataTestId = "undo-toast",
}: UndoToastProps) {
    const [isUndoing, setIsUndoing] = useState(false);

    const id = toast?.id;
    useEffect(() => {
        if (!id) return;
        const timer = window.setTimeout(onDismiss, TOAST_MS);
        return () => window.clearTimeout(timer);
    }, [id, onDismiss]);

    const handleUndo = async () => {
        if (!toast || isUndoing) return;
        setIsUndoing(true);
        try {
            await onUndo(toast.id);
            onDismiss();
        } finally {
            setIsUndoing(false);
        }
    };

    return (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom,0px))] md:bottom-6 z-50 flex justify-center px-4">
            <AnimatePresence>
                {toast && (
                    <m.div
                        key={toast.id}
                        {...fadeRise}
                        role="status"
                        data-testid={dataTestId}
                        className="pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-[22px] border border-(--border-slab) bg-(--bg-card) px-3.5 py-2.5 shadow-dock"
                    >
                        <div className="min-w-0 flex-1 text-xs">
                            <p className="font-semibold text-(--text-ink)">
                                {toast.title}
                            </p>
                            <p className="text-(--text-muted)">
                                <TruncatedText text={toast.subtitle} />
                            </p>
                        </div>
                        <Button
                            variant="secondary"
                            size="sm"
                            isLoading={isUndoing}
                            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                            onClick={() => void handleUndo()}
                            className="shrink-0"
                        >
                            Undo
                        </Button>
                        <button
                            type="button"
                            aria-label="Dismiss"
                            onClick={onDismiss}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-(--text-muted) hover:bg-(--bg-cream) hover:text-(--text-ink) cursor-pointer"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </m.div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default UndoToast;
