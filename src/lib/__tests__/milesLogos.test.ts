import { describe, expect, it } from "vitest";
import { AIRLINE_LOGOS, PRESET_LOGOS, getMilesPoolLogo } from "../milesLogos";
import { AIRLINE_PROGRAMS, BANK_MILES_PRESETS } from "../milesPresets";

describe("getMilesPoolLogo", () => {
    it("covers every airline program and bank preset", () => {
        for (const program of AIRLINE_PROGRAMS) {
            expect(AIRLINE_LOGOS[program.code]).toBeDefined();
        }
        for (const preset of BANK_MILES_PRESETS) {
            expect(PRESET_LOGOS[preset.key]).toBeDefined();
        }
    });

    it("has a bundled file for every mapping", () => {
        const bundled = Object.keys(
            import.meta.glob("../../../public/logos/*.png"),
        );
        const files = new Set([
            ...Object.values(AIRLINE_LOGOS),
            ...Object.values(PRESET_LOGOS),
        ]);
        for (const file of files) {
            expect(bundled).toContain(`../../../public/logos/${file}.png`);
        }
    });

    it("uses the airline for airline pools", () => {
        expect(
            getMilesPoolLogo({
                kind: "airline",
                airline_code: "KF",
                preset_key: null,
                name: "My KF",
            }),
        ).toContain("logos/sia.png");
    });

    it("uses the preset for bank points", () => {
        expect(
            getMilesPoolLogo({
                kind: "bank_points",
                airline_code: null,
                preset_key: "citi_typ",
                name: "Citi ThankYou Points",
            }),
        ).toContain("logos/citibank.png");
    });

    it("matches a custom pool by name or first word", () => {
        expect(
            getMilesPoolLogo({
                kind: "bank_points",
                airline_code: null,
                preset_key: null,
                name: "DBS Points",
            }),
        ).toContain("logos/dbs.png");
        expect(
            getMilesPoolLogo({
                kind: "bank_points",
                airline_code: null,
                preset_key: null,
                name: "Mystery Rewards",
            }),
        ).toBeNull();
    });
});
