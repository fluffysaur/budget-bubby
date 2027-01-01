/**
 * Soft scrim behind the floating app header: page content melts away under it.
 * On Home it starts in the band's tint, then turns to the page colour once the
 * band has scrolled past.
 */

export type VeilSurface = "none" | "band" | "page";

export function HeaderVeil({ surface }: { surface: VeilSurface }) {
    const layer = (shown: boolean) =>
        `absolute inset-x-0 top-0 transition-opacity duration-200 motion-reduce:transition-none ${
            shown ? "opacity-100" : "opacity-0"
        }`;
    return (
        <div
            aria-hidden="true"
            data-testid="header-veil"
            data-surface={surface}
            className="pointer-events-none absolute inset-x-0 top-0"
        >
            <div
                className={`top-veil top-veil-band [--veil:var(--band-tint,var(--bg-cream))] ${layer(surface === "band")}`}
            />
            <div
                className={`top-veil [--veil:var(--bg-cream)] ${layer(surface === "page")}`}
            />
        </div>
    );
}
