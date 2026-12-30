import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import {
    AIRLINE_POOL_PRESETS,
    BANK_MILES_PRESETS,
    type MilesPoolPreset,
} from "../../../lib/milesPresets";
import {
    filterMilesPresets,
    getPresetInitials,
} from "../../../lib/milesPresetSearch";
import type { MilesPoolKind } from "../../../types/finance";
import { Input } from "../../ui";
import { TruncatedText } from "../../ui/TruncatedText";
import { MilesPoolLogo } from "./MilesPoolLogo";

export interface MilesPresetPickerProps {
    /** Show only one group; null shows both. */
    kind?: MilesPoolKind | null;
    /** Preset key, or null for a blank custom pool. */
    onSelect: (presetKey: string | null) => void;
}

function presetMeta(preset: MilesPoolPreset): string {
    if (preset.kind === "airline") return preset.unitLabel;
    const n = preset.conversionRules.length;
    return n > 0
        ? `${n} ${n === 1 ? "airline" : "airlines"}`
        : preset.unitLabel;
}

const TILE_CLASS =
    "flex min-h-11 w-full items-center gap-2.5 rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-2.5 text-left transition-press active:scale-[0.99] hover:border-(--border-field) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--peony)";

function PresetGroup({
    title,
    presets,
    onSelect,
}: {
    title: string;
    presets: MilesPoolPreset[];
    onSelect: (key: string) => void;
}) {
    if (presets.length === 0) return null;
    return (
        <section aria-label={title} className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-(--text-muted)">
                {title}
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {presets.map((preset) => (
                    <button
                        key={preset.key}
                        type="button"
                        className={TILE_CLASS}
                        onClick={() => onSelect(preset.key)}
                    >
                        <MilesPoolLogo
                            name={preset.name}
                            kind={preset.kind}
                            airlineCode={preset.airlineCode}
                            presetKey={preset.key}
                            initials={getPresetInitials(preset.name)}
                        />
                        <span className="min-w-0 flex-1">
                            {/* Wraps: tier variants differ only at the end. */}
                            <span className="block text-sm font-semibold wrap-break-word text-(--text-ink)">
                                {preset.name}
                            </span>
                            <TruncatedText
                                text={presetMeta(preset)}
                                as="div"
                                className="text-xs text-(--text-muted)"
                            />
                        </span>
                    </button>
                ))}
            </div>
        </section>
    );
}

export function MilesPresetPicker({
    kind = null,
    onSelect,
}: MilesPresetPickerProps) {
    const [query, setQuery] = useState("");

    const banks = useMemo(
        () =>
            kind === "airline"
                ? []
                : filterMilesPresets(BANK_MILES_PRESETS, query),
        [kind, query],
    );
    const airlines = useMemo(
        () =>
            kind === "bank_points"
                ? []
                : filterMilesPresets(AIRLINE_POOL_PRESETS, query),
        [kind, query],
    );

    return (
        <div className="space-y-4">
            <Input
                label="Search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                }}
                placeholder="Search programs"
                leftIcon={<Search className="h-4 w-4" />}
            />

            <button
                type="button"
                className={TILE_CLASS}
                onClick={() => onSelect(null)}
            >
                <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-dashed border-(--border-field) bg-(--bg-cream) text-(--text-ink)"
                >
                    <Plus className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-(--text-ink)">
                        Custom
                    </span>
                    <span className="block text-xs text-(--text-muted)">
                        Your own unit and rules
                    </span>
                </span>
            </button>

            <PresetGroup
                title="Bank Points"
                presets={banks}
                onSelect={onSelect}
            />
            <PresetGroup
                title="Airlines"
                presets={airlines}
                onSelect={onSelect}
            />

            {banks.length === 0 && airlines.length === 0 && (
                <p className="text-sm text-(--text-muted)" role="status">
                    No matches. Try another name or pick Custom.
                </p>
            )}
        </div>
    );
}
