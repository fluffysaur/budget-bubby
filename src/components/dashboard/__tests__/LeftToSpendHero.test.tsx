import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { LeftToSpendPulse } from "../LeftToSpendHero";

const summary = {
    totalAllocated: 1000,
    totalSpent: 400.4,
    totalRemaining: 599.6,
    totalPct: 40,
    categories: [],
};

describe("LeftToSpendPulse", () => {
    it("ticks the meter at how much of the month has passed", () => {
        const { rerender } = render(
            <LeftToSpendPulse summary={summary} elapsed={0.25} />,
        );
        expect(screen.getByTestId("meter-marker")).toHaveStyle({ left: "25%" });

        rerender(<LeftToSpendPulse summary={summary} />);
        expect(screen.queryByTestId("meter-marker")).toBeNull();
    });

    it("shows what's spent out of the budget, adding up with what's left", () => {
        render(<LeftToSpendPulse summary={summary} />);
        // S$599 left + S$401 spent = S$1,000
        expect(screen.getByTestId("spent-of-budget")).toHaveTextContent(
            "S$401 / spent of S$1,000",
        );
    });
});
