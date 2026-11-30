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
import { Input } from "../../ui";
import { TruncatedText } from "../../ui/TruncatedText";

export interface MilesPresetPickerProps {
    /** Preset key, or null for a blank custom pool. */
    onSelect: (presetKey: string | null) => void;
}

const AVATAR_TONES = [
    "bg-(--pastel-lilac-light) text-purple-900 dark:bg-purple-950/40 dark:text-(--pastel-lilac)",
    "bg-(--pastel-butter-light) text-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
    "bg-(--pastel-mint-light) text-emerald-900 dark:bg-emerald-950/40 dark:text-(--pastel-mint)",
    "bg-(--pastel-pink-light) text-pink-900 dark:bg-pink-950/40 dark:text-pink-200",
    "bg-(--pastel-coral-light) text-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
];

function toneFor(key: string): string {
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function presetMeta(preset: MilesPoolPreset): string {
    if (preset.kind === "airline") return preset.unitLabel;
    const n = preset.conversionRules.length;
    return n > 0
        ? `${n} ${n === 1 ? "airline" : "airlines"}`
        : preset.unitLabel;
}

const TILE_CLASS =
    "flex min-h-11 w-full items-center gap-2.5 rounded-xl border-2 border-(--border-subtle) bg-(--bg-card) p-2.5 text-left transition-colors hover:border-(--border-ink) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--border-ink)";

function Avatar({ label, tone }: { label: string; tone: string }) {
    return (
        <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-(--border-ink) text-xs font-black ${tone}`}
        >
            {label}
        </span>
    );
}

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
            <h3 className="text-xs font-black uppercase tracking-wide text-(--text-muted)">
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
                        <Avatar
                            label={getPresetInitials(preset.name)}
                            tone={toneFor(preset.key)}
                        />
                        <span className="min-w-0 flex-1">
                            {/* Wraps: tier variants differ only at the end. */}
                            <span className="block text-sm font-bold wrap-break-word text-(--text-ink)">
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

export function MilesPresetPicker({ onSelect }: MilesPresetPickerProps) {
    const [query, setQuery] = useState("");

    const banks = useMemo(
        () => filterMilesPresets(BANK_MILES_PRESETS, query),
        [query],
    );
    const airlines = useMemo(
        () => filterMilesPresets(AIRLINE_POOL_PRESETS, query),
        [query],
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
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-(--border-ink) bg-(--bg-cream) text-(--text-ink)"
                >
                    <Plus className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-(--text-ink)">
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
