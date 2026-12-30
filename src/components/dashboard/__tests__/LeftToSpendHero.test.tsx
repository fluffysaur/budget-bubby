import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LeftToSpendPulse } from "../LeftToSpendHero";

const category = (n: number) => ({
    id: `c${n}`,
    name: `Category ${n}`,
    color: "#10b981",
    spent: 40,
    allocated: 100,
    remaining: 60,
    pct: 40,
});

const summary = {
    totalAllocated: 1000,
    totalSpent: 400,
    totalRemaining: 600,
    totalPct: 40,
    categories: [1, 2].map(category),
};

describe("LeftToSpendPulse", () => {
    it("shows a View Budget link that navigates", () => {
        const onNavigateBudget = vi.fn();
        render(
            <LeftToSpendPulse
                summary={summary}
                onNavigateBudget={onNavigateBudget}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: "View Budget" }));
        expect(onNavigateBudget).toHaveBeenCalledTimes(1);
    });

    it("hides the link without a handler", () => {
        render(<LeftToSpendPulse summary={summary} />);
        expect(screen.queryByText("View Budget")).toBeNull();
    });

    it("ticks the meter at how much of the month has passed", () => {
        const { rerender } = render(
            <LeftToSpendPulse
                summary={{ ...summary, categories: [] }}
                elapsed={0.25}
            />,
        );
        expect(screen.getByTestId("meter-marker")).toHaveStyle({ left: "25%" });

        rerender(<LeftToSpendPulse summary={{ ...summary, categories: [] }} />);
        expect(screen.queryByTestId("meter-marker")).toBeNull();
    });

    it("opens a category's detail when its card is tapped", () => {
        const onSelectCategory = vi.fn();
        render(
            <LeftToSpendPulse
                summary={summary}
                onSelectCategory={onSelectCategory}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: /Category 2/ }));
        expect(onSelectCategory).toHaveBeenCalledWith("c2");
    });

    const many = { ...summary, categories: [1, 2, 3, 4, 5].map(category) };

    it("shows every category in one swipeable row, with no More toggle", () => {
        render(<LeftToSpendPulse summary={many} />);
        const row = screen.getByTestId("category-row");
        expect(row).toHaveClass("flex", "overflow-x-auto", "snap-x");
        expect(row.children).toHaveLength(5);
        expect(screen.queryByText(/More|Show Less/)).toBeNull();
    });

    it("narrows the cards to peek at a fourth only when there is one", () => {
        const peek = "basis-[calc((100%-1.5rem)/2.5)]";
        const { rerender } = render(<LeftToSpendPulse summary={many} />);
        const first = () =>
            screen.getByTestId("category-row").firstElementChild;
        expect(first()).toHaveClass(peek);
        rerender(<LeftToSpendPulse summary={summary} />);
        expect(first()).not.toHaveClass(peek);
        expect(first()).toHaveClass("basis-[calc((100%-1.25rem)/3)]");
    });

    it("keeps only the amount loud on a category card", () => {
        render(<LeftToSpendPulse summary={summary} />);
        const name = screen.getByText("Category 1");
        expect(name).toHaveClass("font-medium", "text-(--text-muted)");
        expect(name).not.toHaveClass("font-display");
    });
});
