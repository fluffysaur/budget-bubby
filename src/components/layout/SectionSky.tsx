/**
 * The top of a Spend, Accounts or Plan page: the section's dock colour fading
 * into the page, with two still clouds. It runs up behind the floating header
 * and scrolls away with the page.
 */

import type { SectionId } from "../../lib/sectionPaths";
import { CloudShape } from "../ui/CloudShape";

export function SectionSky({ section }: { section: SectionId }) {
    return (
        <div
            aria-hidden="true"
            data-testid="section-sky"
            data-section={section}
            className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--header-h)+8rem)] overflow-hidden bg-linear-to-b from-(--band-tint) to-transparent"
        >
            <CloudShape className="absolute top-[calc(var(--header-h)-0.5rem)] left-[54%] h-6 w-14" />
            <CloudShape className="absolute top-[calc(var(--header-h)+3.75rem)] right-[7%] h-4.5 w-11 opacity-80" />
        </div>
    );
}
