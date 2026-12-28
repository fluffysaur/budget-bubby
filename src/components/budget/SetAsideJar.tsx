/**
 * SetAsideJar Component
 * A small jar that fills from the bottom as money is set aside, with a tick
 * once full. Decorative: the tile's label carries the progress.
 */

import { Check } from "lucide-react";

export interface SetAsideJarProps {
    value: number;
    max: number;
    className?: string;
}

export function SetAsideJar({ value, max, className = "" }: SetAsideJarProps) {
    const fill = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;

    return (
        <span
            aria-hidden="true"
            data-testid="set-aside-jar"
            className={`flex w-7 shrink-0 flex-col items-center ${className}`.trim()}
        >
            <span className="h-1.5 w-5 rounded-t-md border-2 border-b-0 border-(--border-ink) bg-(--bg-cream)" />
            <span className="relative h-9 w-full overflow-hidden rounded-lg border-2 border-(--border-ink) bg-(--bg-cream)">
                <span
                    data-testid="set-aside-jar-fill"
                    className="absolute inset-0 origin-bottom bg-(--pastel-mint-dark) transition-transform duration-(--duration-slow) ease-out-soft"
                    style={{ transform: `scaleY(${fill})` }}
                />
                {fill === 1 && (
                    <Check
                        className="absolute inset-0 m-auto h-4 w-4 text-(--text-on-pastel)"
                        strokeWidth={3.5}
                    />
                )}
            </span>
        </span>
    );
}

export default SetAsideJar;
