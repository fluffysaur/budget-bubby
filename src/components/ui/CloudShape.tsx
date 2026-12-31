/** The one cloud drawing, on Home's sky and behind section pages. */
export function CloudShape({ className = "" }: { className?: string }) {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 80 34"
            className={`fill-(--sky-cloud) ${className}`}
        >
            <path d="M18 30h44a11 11 0 0 0 2-21.8A15 15 0 0 0 36 4a13 13 0 0 0-12.5 9.2A9 9 0 0 0 18 30Z" />
        </svg>
    );
}
