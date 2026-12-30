import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { BudgetHero } from "../src/components/budget/BudgetHero";
import { BudgetInsights } from "../src/components/budget/BudgetInsights";
import { closeSheet, openSheet } from "./helpers/sheet";

const base = {
    allocated: 2000,
    spent: 500,
    remaining: 1500,
    setAside: 800,
    savings: 700,
};

describe("BudgetHero", () => {
    it("leads with what's left and splits the budget three ways", () => {
        render(<BudgetHero {...base} />);
        expect(screen.getByTestId("budget-left-amount")).toHaveTextContent(
            "S$1,500.00",
        );
        expect(screen.getByText("On Track")).toBeInTheDocument();
        const items = within(screen.getByTestId("budget-split"))
            .getAllByRole("listitem")
            .map((li) => li.textContent);
        expect(items).toEqual([
            "SpendS$2,000",
            "Set asideS$800",
            "SavingsS$700",
        ]);
    });

    it("leaves out parts with nothing in them", () => {
        render(<BudgetHero {...base} setAside={0} savings={0} />);
        expect(
            within(screen.getByTestId("budget-split")).getAllByRole("listitem"),
        ).toHaveLength(1);
    });

    it("shows how far over it is, with the streak instead of On Track", () => {
        render(
            <BudgetHero
                {...base}
                spent={2100}
                remaining={-100}
                logStreak={4}
            />,
        );
        expect(screen.getByTestId("budget-left-amount")).toHaveTextContent(
            /^S\$100\.00$/,
        );
        expect(screen.getByText("Over by")).toBeInTheDocument();
        expect(screen.getByText("4-day log streak")).toBeInTheDocument();
        expect(screen.queryByText("On Track")).not.toBeInTheDocument();
    });

    it("sits on the page, month beside the figure and action by the label", () => {
        render(
            <BudgetHero
                {...base}
                aside={<button>Month</button>}
                action={<button>Edit Caps</button>}
            />,
        );
        expect(screen.getByTestId("budget-hero").className).not.toContain(
            "shadow-slab",
        );
        const month = screen.getByRole("button", { name: "Month" });
        expect(month.previousElementSibling).toBe(
            screen.getByTestId("budget-left-amount"),
        );
        const labelRow = screen.getByText("Left to Spend").parentElement;
        expect(labelRow).toContainElement(
            screen.getByRole("button", { name: "Edit Caps" }),
        );
    });

    it("keeps the month within reach while loading", () => {
        render(<BudgetHero {...base} loading aside={<button>Month</button>} />);
        expect(screen.getByRole("button", { name: "Month" })).toBeVisible();
    });

    it("shows no figures while loading", () => {
        render(<BudgetHero {...base} loading />);
        expect(
            screen.queryByTestId("budget-left-amount"),
        ).not.toBeInTheDocument();
    });
});

describe("BudgetInsights", () => {
    const views = {
        monthLabel: "Oct 2026",
        surplus: <p>Surplus view</p>,
        savings: <p>Savings view</p>,
        incomeFlow: <p>Income view</p>,
    };

    it.each([
        ["Surplus", "Surplus view"],
        ["Savings", "Savings view"],
        ["Income Flow", "Income view"],
    ])("%s opens its own sheet", async (label, content) => {
        render(<BudgetInsights {...views} />);
        expect(screen.queryByText(content)).not.toBeInTheDocument();
        const sheet = await openSheet(label, label);
        expect(within(sheet).getByText(content)).toBeInTheDocument();
        expect(within(sheet).getByText("Oct 2026")).toBeInTheDocument();
        await closeSheet(label);
    });

    it("hides Savings when there is no savings view", () => {
        render(<BudgetInsights {...views} savings={undefined} />);
        expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(
            ["Surplus", "Income Flow"],
        );
        fireEvent.click(screen.getByRole("button", { name: "Income Flow" }));
        expect(screen.getByText("Income view")).toBeInTheDocument();
    });
});
