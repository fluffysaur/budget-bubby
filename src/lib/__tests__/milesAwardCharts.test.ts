import { describe, expect, it } from "vitest";
import {
    AWARD_CHART_DISCLAIMER,
    AWARD_CHART_LAST_UPDATED,
    evaluateRedemptionTiers,
} from "../milesAwardCharts";

describe("milesAwardCharts", () => {
    it("exposes benchmark metadata and disclaimer", () => {
        expect(AWARD_CHART_LAST_UPDATED).toMatch(/^\d{4}-\d{2}$/);
        expect(AWARD_CHART_DISCLAIMER).toContain("Singapore (SIN)");
    });

    it("evaluates KrisFlyer tiers for 1 pax round-trip vs 2 pax round-trip", () => {
        const single = evaluateRedemptionTiers("KF", 60000, {
            tripType: "round_trip",
            passengers: 1,
        });
        const seaEcon = single.find((t) => t.id === "kf-sea-econ");
        const eaEcon = single.find((t) => t.id === "kf-ea-econ");
        const eaBiz = single.find((t) => t.id === "kf-ea-biz");

        expect(seaEcon?.requiredMiles).toBe(27000);
        expect(seaEcon?.unlocked).toBe(true);
        expect(seaEcon?.shortfall).toBe(0);

        expect(eaEcon?.requiredMiles).toBe(54000);
        expect(eaEcon?.unlocked).toBe(true);

        expect(eaBiz?.requiredMiles).toBe(104000);
        expect(eaBiz?.unlocked).toBe(false);
        expect(eaBiz?.shortfall).toBe(44000);

        const couple = evaluateRedemptionTiers("KF", 60000, {
            tripType: "round_trip",
            passengers: 2,
        });
        const coupleSeaEcon = couple.find((t) => t.id === "kf-sea-econ");
        expect(coupleSeaEcon?.requiredMiles).toBe(54000);
        expect(coupleSeaEcon?.unlocked).toBe(true);
        const coupleEaEcon = couple.find((t) => t.id === "kf-ea-econ");
        expect(coupleEaEcon?.requiredMiles).toBe(108000);
        expect(coupleEaEcon?.unlocked).toBe(false);
        expect(coupleEaEcon?.shortfall).toBe(48000);
    });

    it("evaluates one-way tiers across other supported airlines", () => {
        for (const code of ["AM", "AVIOS", "EVA", "FB", "JAL"]) {
            const tiers = evaluateRedemptionTiers(code, 50000, {
                tripType: "one_way",
                passengers: 1,
            });
            expect(tiers.length).toBeGreaterThan(0);
            expect(tiers.some((t) => t.unlocked)).toBe(true);
        }
    });
});
