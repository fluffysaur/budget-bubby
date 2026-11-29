import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LeftToSpendHero } from "../LeftToSpendHero";

vi.mock("../../../hooks/useMoneyMask", () => ({
    useMoneyMask: () => (s: string) => s,
}));
vi.mock("../../ui/CurrencyText", () => ({
    CurrencyText: ({ amount }: { amount: number }) => <span>{amount}</span>,
}));

const summary = {
    totalAllocated: 1000,
    totalSpent: 400,
    totalRemaining: 600,
    totalPct: 40,
    categories: [],
};

describe("LeftToSpendHero footer", () => {
    it("shows a View Budget footer that navigates", () => {
        const onNavigateBudget = vi.fn();
        render(
            <LeftToSpendHero
                summary={summary}
                onNavigateBudget={onNavigateBudget}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: /View Budget/i }));
        expect(onNavigateBudget).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("button", { name: "Budget" })).toBeNull();
    });

    it("hides the footer without a handler", () => {
        render(<LeftToSpendHero summary={summary} />);
        expect(screen.queryByText("View Budget")).toBeNull();
    });
});
