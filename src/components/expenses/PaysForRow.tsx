/** Opens the picker for the recurring item a spend pays for. */

import { ChevronRight, Repeat } from "lucide-react";

export function PaysForRow({ onOpen }: { onOpen: () => void }) {
    return (
        <button
            type="button"
            aria-haspopup="dialog"
            onClick={onOpen}
            className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-2xl bg-(--bg-cream) px-3 text-left text-sm font-semibold text-(--text-ink) transition-press active:scale-[0.99]"
        >
            <Repeat
                className="h-4 w-4 shrink-0 text-(--text-muted)"
                strokeWidth={2.5}
                aria-hidden="true"
            />
            <span className="min-w-0 flex-1">Pays for a recurring item</span>
            <ChevronRight
                className="h-4 w-4 shrink-0 text-(--text-muted)"
                aria-hidden="true"
            />
        </button>
    );
}

export default PaysForRow;
