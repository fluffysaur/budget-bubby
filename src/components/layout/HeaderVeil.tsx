/**
 * Soft scrim behind the floating app header: page content melts away under it,
 * with a few pastel sparkles. On Home it starts in the band's tint, then turns
 * to the page colour once the band has scrolled past.
 */

const SPARKLES = [
    { cls: "left-[37%] top-3 text-(--tone-near)", glyph: "✦", delay: "0s" },
    { cls: "left-[46%] top-9 text-(--peony)", glyph: "•", delay: "1.1s" },
    { cls: "left-[4%] top-15 text-(--tone-ok)", glyph: "•", delay: "2s" },
    { cls: "left-[71%] top-16 text-(--peony)", glyph: "✦", delay: "0.6s" },
    { cls: "left-[95%] top-15 text-(--tone-near)", glyph: "•", delay: "1.6s" },
];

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
                className={`top-veil [--veil:var(--band-tint,var(--bg-cream))] ${layer(surface === "band")}`}
            />
            <div
                className={`top-veil [--veil:var(--bg-cream)] ${layer(surface === "page")}`}
            />
            <div className={layer(surface !== "none")}>
                {SPARKLES.map(({ cls, glyph, delay }) => (
                    <span
                        key={cls}
                        className={`animate-veil-sparkle absolute text-2xs leading-none opacity-60 ${cls}`}
                        style={{ animationDelay: delay }}
                    >
                        {glyph}
                    </span>
                ))}
            </div>
        </div>
    );
}
