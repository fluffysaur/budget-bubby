/**
 * A little Home in this phone's theme, so a tap on App Theme shows straight
 * away. Shapes stand in for figures: these are not the user's numbers.
 */

import type { BandKey } from "../../lib/bubby/greeting";
import { TruncatedText } from "../ui/TruncatedText";

export interface HomePreviewProps {
    band: BandKey;
    greeting: string;
}

export function HomePreview({ band, greeting }: HomePreviewProps) {
    return (
        <div
            aria-hidden="true"
            data-testid="home-preview"
            className="pointer-events-none h-full w-full overflow-hidden rounded-t-[26px] border-4 border-b-0 border-(--bg-card) bg-(--bg-canvas) shadow-dock"
        >
            <div data-band={band} className="on-home-block bg-(image:--band-bg) p-4 bold:mb-4 bold:rounded-b-2xl bold:bg-(--home-block) bold:bg-none">
                <TruncatedText
                    text={greeting}
                    className="text-xs text-(--text-muted)"
                />
                <div className="mt-2 h-6 w-28 rounded-lg bg-(--text-ink)" />
                <div className="mt-3 h-2 rounded-full bg-(--bg-card)">
                    <div className="h-full w-3/5 rounded-full bg-(--tone-ok)" />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                    {["w-3/5", "w-4/5", "w-1/2"].map((width) => (
                        <div
                            key={width}
                            className="h-12 rounded-xl bg-(--bg-card) p-2"
                        >
                            <div
                                className={`h-1.5 rounded-full bg-(--oat) ${width}`}
                            />
                        </div>
                    ))}
                </div>
            </div>
            <div className="px-4 pb-4">
                <div className="space-y-3 rounded-xl bg-(--bg-card) p-3">
                    <div className="flex gap-2">
                        <div className="h-4 w-12 rounded-full bg-(--selected)" />
                        <div className="h-4 w-12 rounded-full bg-(--oat)" />
                    </div>
                    <div className="h-6 w-1/2 rounded-full bg-(--button-main)" />
                </div>
            </div>
        </div>
    );
}
