import { describe, expect, it } from "vitest";
import { KIND_RANK, sortHomeAlerts, type HomeAlert } from "../homeAlerts";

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
