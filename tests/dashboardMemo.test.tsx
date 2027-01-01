import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { CategoryTiles } from "../src/components/dashboard/CategoryTiles";

const meterRenders = vi.fn();

vi.mock("../src/components/dashboard/CategoryMeterCard", () => ({
    CategoryMeterCard: ({ name }: { name: string }) => {
        meterRenders(name);
        return <div>{name}</div>;
    },
}));

const categories = [
    {
        id: "c1",
        name: "Groceries",
        color: "#10b981",
        spent: 40,
        used: 40,
        allocated: 100,
        remaining: 60,
        pct: 40,
    },
];

describe("CategoryTiles memoization", () => {
    it("skips re-rendering when the parent re-renders with the same props", () => {
        const onBudget = vi.fn();
        meterRenders.mockClear();
        const ui = (items: typeof categories) => (
            <CategoryTiles categories={items} onNavigateBudget={onBudget} />
        );
        const { rerender } = render(ui(categories));
        expect(meterRenders).toHaveBeenCalledTimes(1);

        rerender(ui(categories));
        expect(meterRenders).toHaveBeenCalledTimes(1);

        rerender(ui([{ ...categories[0], remaining: 50 }]));
        expect(meterRenders).toHaveBeenCalledTimes(2);
    });
});
