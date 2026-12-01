import type { MilesPool } from "../types/finance";
import { getInstitutionLogo, getLogoUrl } from "./institutionLogos";

/** Airline code -> bundled logo file. */
export const AIRLINE_LOGOS: Record<string, string> = {
    KF: "sia",
    AM: "cathay",
    AVIOS: "ba",
    EVA: "eva",
    FB: "af",
    JAL: "jal",
};

/** Bank points preset key -> bundled logo file. */
export const PRESET_LOGOS: Record<string, string> = {
    ocbc_90n: "ocbc",
    ocbc_dollars: "ocbc",
    citi_miles: "citibank",
    citi_typ: "citibank",
    hsbc_rewards: "hsbc",
    sc_360_t1: "stanchart",
    sc_360_t2: "stanchart",
    uob_uni: "uob",
    heymax: "heymax",
};

type LogoSource = Pick<
    MilesPool,
    "kind" | "airline_code" | "preset_key" | "name"
>;

/**
 * Logo for a miles pool or preset: its airline, then its preset's bank, then
 * a bank named by the pool name or its first word ("DBS Points" -> DBS).
 */
export function getMilesPoolLogo(pool: LogoSource): string | null {
    if (pool.kind === "airline" && pool.airline_code) {
        const file = AIRLINE_LOGOS[pool.airline_code];
        if (file) return getLogoUrl(file);
    }
    if (pool.preset_key && Object.hasOwn(PRESET_LOGOS, pool.preset_key)) {
        return getLogoUrl(PRESET_LOGOS[pool.preset_key]);
    }
    const firstWord = pool.name.trim().split(/\s+/)[0] ?? "";
    return getInstitutionLogo(pool.name) ?? getInstitutionLogo(firstWord);
}
