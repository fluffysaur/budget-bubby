/** A small tilted rubber stamp on closed accounts and cards. */

export function ClosedStamp({ className = "" }: { className?: string }) {
    return (
        <span
            data-testid="closed-stamp"
            className={`inline-block shrink-0 -rotate-6 rounded-md border-2 border-(--button-danger-ink) bg-(--button-danger) px-1.5 py-0.5 font-display text-2xs leading-none font-extrabold tracking-wider text-(--button-danger-ink) ${className}`}
        >
            CLOSED
        </span>
    );
}

export default ClosedStamp;
