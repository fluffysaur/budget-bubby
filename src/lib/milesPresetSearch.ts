import type { MilesPoolPreset } from "./milesPresets";
import { getAirlineProgram } from "./milesPresets";

/** 1-2 letter initials for a preset avatar, e.g. "OCBC 90°N" -> "O9", "KrisFlyer" -> "KF". */
export function getPresetInitials(name: string): string {
    const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
    if (words.length === 0) return "?";
    if (words.length === 1) {
        const word = words[0];
        const secondCap = word.slice(1).match(/[A-Z]/)?.[0];
        return (word[0] + (secondCap ?? word[1] ?? "")).toUpperCase();
    }
    return (words[0][0] + words[1][0]).toUpperCase();
}

/** Case-insensitive match on preset name, short name and airline programme name. */
export function filterMilesPresets(
    presets: MilesPoolPreset[],
    query: string,
): MilesPoolPreset[] {
    const q = query.trim().toLowerCase();
    if (!q) return presets;
    return presets.filter((p) => {
        const program = getAirlineProgram(p.airlineCode);
        return [p.name, program?.shortName, program?.name].some((field) =>
            field?.toLowerCase().includes(q),
        );
    });
}
