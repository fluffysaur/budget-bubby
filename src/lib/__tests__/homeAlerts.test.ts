import { describe, expect, it } from "vitest";
import {
    KIND_RANK,
    buildPiggyAlerts,
    sortHomeAlerts,
    type HomeAlert,
} from "../homeAlerts";
import type { PiggyBank, PiggyCoin } from "../../types/finance";

function makeAlert(kind: HomeAlert["kind"], id: string): HomeAlert {
    return {
        id,
        kind,
        signature: id,
        title: id,
        meta: "",
        figure: { kind: "count", value: 1 },
        caption: "",
        cta: "Go",
    };
}

describe("homeAlerts priority", () => {
    it("ranks inbox first before over-cap, due bills, near-cap, and recap", () => {
        expect(KIND_RANK.inbox).toBeLessThan(KIND_RANK["cap-over"]);
        expect(KIND_RANK["cap-over"]).toBeLessThan(KIND_RANK.bill);
        expect(KIND_RANK.bill).toBeLessThan(KIND_RANK["cap-near"]);
        expect(KIND_RANK["cap-near"]).toBeLessThan(KIND_RANK.recap);
    });

    it("sorts inbox alert ahead of due card bill alerts", () => {
        const sorted = sortHomeAlerts([
            makeAlert("recap", "r1"),
            makeAlert("bill", "b1"),
            makeAlert("cap-over", "c1"),
            makeAlert("cap-near", "c2"),
            makeAlert("inbox", "inbox"),
        ]);
        expect(sorted.map((a) => a.kind)).toEqual([
            "inbox",
            "cap-over",
            "bill",
            "cap-near",
            "recap",
        ]);
    });
});

describe("buildPiggyAlerts", () => {
    const sharedFull: PiggyBank = {
        id: "p-full",
        household_id: "hh1",
        owner_id: null,
        name: "Ramen Jar",
        target_amount: 50,
        smashed_at: null,
        smashed_by: null,
        created_at: "2026-11-01T00:00:00.000Z",
    };
    const sharedSmashed: PiggyBank = {
        id: "p-smash",
        household_id: "hh1",
        owner_id: null,
        name: "Staycay",
        target_amount: 100,
        smashed_at: "2026-12-01T10:00:00.000Z",
        smashed_by: "m2",
        created_at: "2026-11-01T00:00:00.000Z",
    };
    const personalFull: PiggyBank = {
        id: "p-personal",
        household_id: "hh1",
        owner_id: "m2",
        name: "Personal Jar",
        target_amount: 20,
        smashed_at: null,
        smashed_by: null,
        created_at: "2026-11-01T00:00:00.000Z",
    };
    const coins: PiggyCoin[] = [
        {
            id: "c1",
            household_id: "hh1",
            piggy_id: "p-full",
            member_id: "m2",
            amount: 50,
            created_at: "2026-12-01T00:00:00.000Z",
        },
        {
            id: "c2",
            household_id: "hh1",
            piggy_id: "p-smash",
            member_id: "m1",
            amount: 100,
            created_at: "2026-11-25T00:00:00.000Z",
        },
        {
            id: "c3",
            household_id: "hh1",
            piggy_id: "p-personal",
            member_id: "m2",
            amount: 20,
            created_at: "2026-12-01T00:00:00.000Z",
        },
    ];

    it("notifies partner when a shared piggy fills or is smashed", () => {
        const alerts = buildPiggyAlerts(
            [sharedFull, sharedSmashed, personalFull],
            coins,
            "m1",
            "2026-12-03",
        );
        expect(alerts.map((a) => a.kind)).toEqual([
            "piggy-full",
            "piggy-smashed",
        ]);
        expect(alerts[0].id).toBe("piggy-full:p-full");
        expect(alerts[1].id).toBe("piggy-smashed:p-smash");
    });

    it("skips alerts for actions done by the current member or older than 14 days", () => {
        const selfAlerts = buildPiggyAlerts(
            [sharedFull, sharedSmashed],
            coins,
            "m2",
            "2026-12-03",
        );
        expect(selfAlerts).toEqual([]);

        const staleAlerts = buildPiggyAlerts(
            [sharedSmashed],
            coins,
            "m1",
            "2026-12-20",
        );
        expect(staleAlerts).toEqual([]);
    });
});
