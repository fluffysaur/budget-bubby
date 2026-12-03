import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { CategoriesHeader } from "../src/components/budget/CategoriesHeader";

describe("CategoriesHeader", () => {
    it.each([
        ["under", 500, "S$500.00 / S$1,000.00"],
        ["over", 1200, "S$1,200.00 / S$1,000.00"],
    ])(
        "shows spent / allocated in ink with no bar when %s cap",
        (_, spent, text) => {
            render(<CategoriesHeader allocated={1000} spent={spent} />);
            const figures = screen.getByRole("heading").nextElementSibling;
            expect(figures?.textContent?.replace(/\s+/g, " ").trim()).toBe(
                text,
            );
            expect(figures?.innerHTML).toContain("text-(--text-ink)");
            expect(figures?.innerHTML).not.toContain("accent-coral");
            expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
        },
    );
});
