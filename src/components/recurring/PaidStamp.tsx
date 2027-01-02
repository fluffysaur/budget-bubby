/** A small tilted rubber stamp on recurring items that are paid. */

export function PaidStamp({ className = "" }: { className?: string }) {
    return (
        <span
            data-testid="paid-stamp"
            className={`inline-block shrink-0 -rotate-6 rounded-md border-2 border-(--tone-ok-text) bg-(--tone-ok-bg) px-1.5 py-0.5 font-display text-2xs leading-none font-extrabold tracking-wider text-(--tone-ok-text) ${className}`}
        >
            PAID
        </span>
    );
}

export default PaidStamp;
