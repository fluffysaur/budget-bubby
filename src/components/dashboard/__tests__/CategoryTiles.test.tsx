import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { CategoryTiles } from "../CategoryTiles";

const category = (n: number) => ({
    id: `c${n}`,
    name: `Category ${n}`,
    color: "#10b981",
    spent: 40,
    used: 40,
    allocated: 100,
    remaining: 60,
    pct: 40,
});
const many = [1, 2, 3, 4, 5].map(category);

describe("CategoryTiles", () => {
    it("shows every category in a grid, two across on a phone", () => {
        render(<CategoryTiles categories={many} />);
        const grid = screen.getByTestId("category-tiles");
        expect(grid).toHaveClass("grid", "grid-cols-2");
        expect(grid.children).toHaveLength(5);
        expect(screen.queryByText(/More|Show Less/)).toBeNull();
    });

    it("shows left, spent and budget on each tile", () => {
        render(<CategoryTiles categories={[category(1)]} />);
        const tile = screen.getByTestId("category-tiles");
        expect(
            within(tile).getByTestId("category-meter-amount"),
        ).toHaveTextContent("S$60 left");
        expect(within(tile).getByTestId("spent-of-budget")).toHaveTextContent(
            "S$40 / spent of S$100",
        );
    });

    it("counts what Buffer covered as spent, so it matches the bar", () => {
        render(
            <CategoryTiles
                categories={[
                    {
                        ...category(1),
                        name: "Buffer",
                        spent: 0,
                        used: 30,
                        remaining: 70,
                        pct: 30,
                        status: "buffer",
                    },
                ]}
            />,
        );
        expect(screen.getByTestId("spent-of-budget")).toHaveTextContent(
            "S$30 / spent of S$100",
        );
    });

    it("opens a category's detail when its tile is tapped", () => {
        const onSelectCategory = vi.fn();
        render(
            <CategoryTiles
                categories={many}
                onSelectCategory={onSelectCategory}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: /Category 2/ }));
        expect(onSelectCategory).toHaveBeenCalledWith("c2");
    });

    it("links to the Budget page only when it can", () => {
        const onNavigateBudget = vi.fn();
        const { rerender } = render(
            <CategoryTiles
                categories={many}
                onNavigateBudget={onNavigateBudget}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: "View Budget" }));
        expect(onNavigateBudget).toHaveBeenCalledTimes(1);
        rerender(<CategoryTiles categories={many} />);
        expect(screen.queryByText("View Budget")).toBeNull();
    });

    it("renders nothing without categories", () => {
        const { container } = render(<CategoryTiles categories={[]} />);
        expect(container).toBeEmptyDOMElement();
    });
});
