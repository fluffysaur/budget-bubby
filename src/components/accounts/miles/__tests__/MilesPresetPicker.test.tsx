import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MilesPresetPicker } from "../MilesPresetPicker";
import {
    filterMilesPresets,
    getPresetInitials,
} from "../../../../lib/milesPresetSearch";
import {
    AIRLINE_POOL_PRESETS,
    BANK_MILES_PRESETS,
} from "../../../../lib/milesPresets";

describe("milesPresetSearch", () => {
    it("derives initials", () => {
        expect(getPresetInitials("OCBC 90°N")).toBe("O9");
        expect(getPresetInitials("KrisFlyer")).toBe("KF");
        expect(getPresetInitials("Citi Miles")).toBe("CM");
    });

    it("filters by name and airline programme name", () => {
        expect(filterMilesPresets(BANK_MILES_PRESETS, "")).toHaveLength(
            BANK_MILES_PRESETS.length,
        );
        const hits = filterMilesPresets(AIRLINE_POOL_PRESETS, "singapore");
        expect(hits.map((p) => p.airlineCode)).toEqual(["KF"]);
        expect(filterMilesPresets(BANK_MILES_PRESETS, "zzzz")).toEqual([]);
    });
});

describe("MilesPresetPicker", () => {
    it("groups tiles, filters on search and selects", () => {
        const onSelect = vi.fn();
        render(<MilesPresetPicker onSelect={onSelect} />);
        expect(screen.getByText("Bank Points")).toBeTruthy();
        expect(screen.getByText("Airlines")).toBeTruthy();

        fireEvent.change(screen.getByLabelText("Search"), {
            target: { value: "krisflyer" },
        });
        expect(screen.queryByText("Bank Points")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /KrisFlyer/ }));
        expect(onSelect).toHaveBeenCalledWith("airline_kf");

        fireEvent.click(screen.getByRole("button", { name: /Custom/ }));
        expect(onSelect).toHaveBeenLastCalledWith(null);
    });

    it("shows an empty state", () => {
        render(<MilesPresetPicker onSelect={vi.fn()} />);
        fireEvent.change(screen.getByLabelText("Search"), {
            target: { value: "zzzz" },
        });
        expect(screen.getByRole("status")).toBeTruthy();
    });
});
