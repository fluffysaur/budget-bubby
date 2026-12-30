import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { getSelectTrigger, openSelect } from "./helpers/select";
import { openSheet } from "./helpers/sheet";
import { MemoryRouter } from "react-router-dom";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { BonusLogPanel } from "../src/components/bonus/BonusLogPanel";
import { mockFinanceService } from "../src/services/mockFinanceService";
import * as soundEffects from "../src/lib/soundEffects";
import { cloneDefaultSplit, computeBonusSplit } from "../src/lib/bonusFormulas";

const SAM = "mem-00000000-0012";

const openYear = (year = new Date().getFullYear()) =>
    openSheet(new RegExp(`^${year}`), String(year));

function renderPanel() {
    return render(
        <MemoryRouter>
            <HouseholdProvider>
                <BonusLogPanel />
            </HouseholdProvider>
        </MemoryRouter>,
    );
}

async function seedBonus(
    overrides: { received_on?: string; recipient_id?: string } = {},
) {
    return mockFinanceService.saveBonusEvent({
        recipient_id: overrides.recipient_id ?? SAM,
        type: "performance",
        received_on:
            overrides.received_on ?? `${new Date().getFullYear()}-03-10`,
        gross: 10000,
        cpf: 2000,
        note: "FY26 Performance",
        split: computeBonusSplit(8000, cloneDefaultSplit()),
    });
}

describe("BonusLogPanel", () => {
    beforeEach(() => {
        mockFinanceService.resetData();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        mockFinanceService.resetData();
    });

    it("shows the empty state formula", async () => {
        renderPanel();
        expect(await screen.findByText("No Bonuses")).toBeInTheDocument();
        expect(
            screen.getByText("Log a bonus to track it."),
        ).toBeInTheDocument();
        expect(
            screen.getAllByRole("button", { name: "Log Bonus" }).length,
        ).toBe(2);
    });

    it("logs a bonus: auto CPF, split and celebration", async () => {
        const chime = vi
            .spyOn(soundEffects, "playChaChingSound")
            .mockImplementation(() => {});
        renderPanel();
        fireEvent.click(
            (await screen.findAllByRole("button", { name: "Log Bonus" }))[0],
        );

        const next = await screen.findByRole("button", { name: "Next" });
        expect(next).toBeDisabled();

        fireEvent.change(screen.getByLabelText("Gross"), {
            target: { value: "10000" },
        });
        const cpfInput = screen.getByLabelText("CPF") as HTMLInputElement;
        expect(cpfInput.value).toBe("2,000.00");
        expect(screen.getByText("Auto")).toBeInTheDocument();

        // Override, then reset back to auto
        fireEvent.change(cpfInput, { target: { value: "1500" } });
        expect(screen.getByTestId("bonus-net")).toHaveTextContent("8,500.00");
        fireEvent.click(screen.getByRole("button", { name: "Reset" }));
        expect((screen.getByLabelText("CPF") as HTMLInputElement).value).toBe(
            "2,000.00",
        );
        expect(screen.getByTestId("bonus-net")).toHaveTextContent("8,000.00");

        expect(next).toBeEnabled();
        fireEvent.click(next);

        // Default split: Goals 40% of S$8,000
        expect(
            await screen.findByTestId("bonus-split-goals"),
        ).toHaveTextContent("3,200.00");

        // Editing one bucket rebalances the others to 100%
        fireEvent.change(screen.getByLabelText("Tithing %"), {
            target: { value: "20" },
        });
        const pctValues = [
            "Tithing",
            "Goals",
            "Savings",
            "Investments",
            "Lifestyle",
        ].map((l) =>
            parseFloat(
                (screen.getByLabelText(`${l} %`) as HTMLInputElement).value,
            ),
        );
        expect(Math.round(pctValues.reduce((s, v) => s + v, 0))).toBe(100);
        expect(screen.queryByText(/not 100%/)).not.toBeInTheDocument();

        const submit = screen
            .getAllByRole("button", { name: "Log Bonus" })
            .at(-1)!;
        expect(submit).toBeEnabled();
        fireEvent.click(submit);

        expect(
            await screen.findByTestId("bonus-celebration"),
        ).toHaveTextContent("bonus logged");
        expect(chime).toHaveBeenCalled();
        const sheet = await openYear();
        expect(within(sheet).getByTestId("bonus-row")).toBeInTheDocument();

        const { events } = await mockFinanceService.getBonusEvents();
        expect(events).toHaveLength(1);
    });

    it("shows year-to-date totals with cents", async () => {
        await seedBonus();
        renderPanel();

        expect(await screen.findByTestId("bonus-hero")).toHaveTextContent(
            "S$8,000.00",
        );
        const year = new Date().getFullYear();
        expect(
            screen.getByRole("button", { name: new RegExp(`^${year}`) }),
        ).toHaveTextContent(/1 bonus.*S\$8,000\.00/);

        const sheet = await openSheet("Breakdown", "Breakdown");
        const table = within(sheet).getByTestId("bonus-ytd-table");
        expect(within(table).getAllByText("S$10,000.00")).not.toHaveLength(0);
        expect(within(table).getAllByText("S$8,000.00")).not.toHaveLength(0);
        expect(within(sheet).getByText("20% avg")).toBeInTheDocument();
    });

    it("has no split bar when only one person has bonuses", async () => {
        await seedBonus();
        renderPanel();
        await screen.findByTestId("bonus-hero");
        expect(
            screen.queryByRole("img", { name: "Net by person" }),
        ).not.toBeInTheDocument();
    });

    it("splits the hero by person when two people have bonuses", async () => {
        await seedBonus();
        await seedBonus({ recipient_id: "mem-00000000-0011" });
        renderPanel();
        const hero = await screen.findByTestId("bonus-hero");
        expect(
            await within(hero).findByRole("img", { name: "Net by person" }),
        ).toBeInTheDocument();
        const legend = within(hero).getAllByRole("listitem");
        expect(legend).toHaveLength(2);
        expect(legend.map((l) => l.textContent).join()).toMatch(/Sam/);
    });

    it("shows gross, CPF and net in the year sheet", async () => {
        await seedBonus();
        renderPanel();
        const sheet = await openYear();
        for (const label of ["Gross", "CPF", "Net"]) {
            expect(within(sheet).getByText(label)).toBeInTheDocument();
        }
        expect(within(sheet).getByText("S$2,000.00")).toBeInTheDocument();
    });

    it("pre-fills edit and does not celebrate on save", async () => {
        const chime = vi
            .spyOn(soundEffects, "playChaChingSound")
            .mockImplementation(() => {});
        await seedBonus();
        renderPanel();

        await openYear();
        fireEvent.click(screen.getByRole("button", { name: "Edit bonus" }));
        expect(await screen.findByText("Edit Bonus")).toBeInTheDocument();
        expect((screen.getByLabelText("Gross") as HTMLInputElement).value).toBe(
            "10,000.00",
        );
        expect((screen.getByLabelText("Note") as HTMLInputElement).value).toBe(
            "FY26 Performance",
        );

        fireEvent.click(screen.getByRole("button", { name: "Next" }));
        expect(screen.queryByLabelText(/^Amount for /)).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() =>
            expect(screen.queryByText("Edit Bonus")).not.toBeInTheDocument(),
        );
        expect(
            screen.queryByTestId("bonus-celebration"),
        ).not.toBeInTheDocument();
        expect(chime).not.toHaveBeenCalled();
    });

    it("confirms delete without goals copy", async () => {
        await seedBonus();
        renderPanel();
        await openYear();
        fireEvent.click(screen.getByRole("button", { name: "Delete bonus" }));
        expect(await screen.findByText("Delete Bonus?")).toBeInTheDocument();
        expect(screen.getByText(/Performance for Sam\./)).toBeInTheDocument();
        expect(screen.queryByText(/from goals/)).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        expect(await screen.findByText("No Bonuses")).toBeInTheDocument();
    });

    it("groups by year and renders the YTD table", async () => {
        const year = new Date().getFullYear();
        await seedBonus({ received_on: `${year}-03-10` });
        await seedBonus({ received_on: `${year - 1}-12-15` });
        renderPanel();

        expect(
            await screen.findByRole("button", {
                name: new RegExp(`^${year - 1}`),
            }),
        ).toBeInTheDocument();
        await openSheet("Breakdown", "Breakdown");
        const table = screen.getByTestId("bonus-ytd-table");
        expect(within(table).getByText("Sam")).toBeInTheDocument();
        expect(within(table).getByText("Household")).toBeInTheDocument();
        expect(getSelectTrigger("Year")).toHaveTextContent(String(year));
        const listbox = await openSelect("Year");
        expect(
            within(listbox).getByRole("option", { name: String(year - 1) }),
        ).toBeInTheDocument();
    });
});
