/**
 * Edit Budget modal redesign: tabs, member chips, unit toggle, grouped rows,
 * actions menu and cross-tab validation.
 */

import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
    act,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { BudgetEditorModal } from "../src/components/budget/BudgetEditorModal";
import { BudgetPage } from "../src/pages/BudgetPage";
import { financeService } from "../src/services/financeService";
import {
    mockCategories,
    mockBaseProfiles,
    mockBaseAllocations,
    mockMembers,
} from "../src/data/mockSeedData";

const profile = mockBaseProfiles[0];
const allocations = mockBaseAllocations.filter(
    (a) => a.profile_id === profile.id,
);
const foodCat = mockCategories.find((c) => c.name.toLowerCase() === "food")!;

function renderModal(
    props: Partial<React.ComponentProps<typeof BudgetEditorModal>> = {},
) {
    return render(
        <BudgetEditorModal
            isOpen={true}
            onClose={vi.fn()}
            profile={profile}
            allocations={allocations}
            categories={mockCategories}
            members={mockMembers}
            {...props}
        />,
    );
}

describe("BudgetEditorModal tabs and header", () => {
    beforeEach(() => {
        window.localStorage.removeItem("bb.allocationUnit");
        vi.restoreAllMocks();
    });

    it("opens on Allocations and switches to Income", () => {
        renderModal();

        const allocTab = screen.getByRole("tab", { name: /allocations/i });
        const incomeTab = screen.getByRole("tab", { name: /income/i });
        expect(allocTab).toHaveAttribute("aria-selected", "true");
        expect(
            screen.getByRole("tabpanel", { name: "Allocations" }),
        ).toBeVisible();
        expect(
            screen.queryByRole("tabpanel", { name: "Income" }),
        ).not.toBeInTheDocument();

        fireEvent.click(incomeTab);

        expect(incomeTab).toHaveAttribute("aria-selected", "true");
        expect(screen.getByRole("tabpanel", { name: "Income" })).toBeVisible();
        expect(
            screen.getByLabelText(/gross salary/i, { selector: "input" }),
        ).toBeVisible();
    });

    it("shows the member name as subtitle and no chips outside Combined view", () => {
        renderModal();

        expect(screen.getByText("Alex")).toBeInTheDocument();
        expect(screen.queryByRole("group", { name: "Member" })).toBeNull();
        expect(
            screen.queryByTestId(`member-chip-${mockMembers[1].id}`),
        ).toBeNull();
    });

    it("shows member chips only when the switcher is enabled", () => {
        renderModal({ showMemberSwitcher: true });

        const group = screen.getByRole("group", { name: "Member" });
        const chips = within(group).getAllByRole("button");
        expect(chips.map((c) => c.textContent)).toEqual(
            mockMembers.map((m) => m.display_name),
        );
        expect(
            screen.getByTestId(`member-chip-${profile.owner_id}`),
        ).toHaveAttribute("aria-pressed", "true");
    });

    it("switches member immediately when the form is clean", () => {
        const onSelectMember = vi.fn();
        renderModal({ showMemberSwitcher: true, onSelectMember });

        fireEvent.click(screen.getByTestId(`member-chip-${mockMembers[1].id}`));

        expect(onSelectMember).toHaveBeenCalledWith(mockMembers[1].id);
        expect(screen.queryByText("Discard changes?")).toBeNull();
    });

    it("does not ask again after discarding and switching member", async () => {
        const onSelectMember = vi.fn();
        const other = mockBaseProfiles[1];
        const view = renderModal({ showMemberSwitcher: true, onSelectMember });

        fireEvent.change(screen.getByLabelText(/gross salary/i, { selector: "input" }), {
            target: { value: "7100" },
        });
        fireEvent.click(screen.getByTestId(`member-chip-${other.owner_id}`));
        fireEvent.click(
            await screen.findByRole("button", { name: /discard/i }),
        );

        view.rerender(
            <BudgetEditorModal
                isOpen={true}
                onClose={vi.fn()}
                profile={other}
                allocations={mockBaseAllocations.filter(
                    (a) => a.profile_id === other.id,
                )}
                categories={mockCategories}
                members={mockMembers}
                showMemberSwitcher
                onSelectMember={onSelectMember}
            />,
        );
        await waitFor(() =>
            expect(screen.queryByText("Discard changes?")).toBeNull(),
        );
        onSelectMember.mockClear();

        fireEvent.click(screen.getByTestId(`member-chip-${profile.owner_id}`));

        expect(screen.queryByText("Discard changes?")).toBeNull();
        expect(onSelectMember).toHaveBeenCalledWith(profile.owner_id);
    });

    it("asks to discard changes before switching member when dirty", async () => {
        const onSelectMember = vi.fn();
        renderModal({ showMemberSwitcher: true, onSelectMember });

        fireEvent.change(screen.getByLabelText(/gross salary/i, { selector: "input" }), {
            target: { value: "7100" },
        });
        fireEvent.click(screen.getByTestId(`member-chip-${mockMembers[1].id}`));

        expect(await screen.findByText("Discard changes?")).toBeInTheDocument();
        expect(onSelectMember).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole("button", { name: /keep editing/i }));
        await waitFor(() =>
            expect(screen.queryByText("Discard changes?")).toBeNull(),
        );
        expect(onSelectMember).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId(`member-chip-${mockMembers[1].id}`));
        fireEvent.click(
            await screen.findByRole("button", { name: /discard/i }),
        );
        expect(onSelectMember).toHaveBeenCalledWith(mockMembers[1].id);
    });
});

describe("BudgetEditorModal allocations", () => {
    beforeEach(() => {
        window.localStorage.removeItem("bb.allocationUnit");
        vi.restoreAllMocks();
    });

    it("defaults to % and persists the S$ choice", () => {
        const first = renderModal();
        expect(screen.getByRole("tab", { name: "%" })).toHaveAttribute(
            "aria-selected",
            "true",
        );
        expect(screen.getByLabelText(/food/i)).toBeInTheDocument();
        expect(
            screen.queryByTestId(`cat-dollar-input-${foodCat.id}`),
        ).toBeNull();

        fireEvent.click(screen.getByRole("tab", { name: "S$" }));
        expect(
            screen.getByTestId(`cat-dollar-input-${foodCat.id}`),
        ).toBeInTheDocument();
        expect(screen.queryByLabelText(/food/i)).toBeNull();
        expect(window.localStorage.getItem("bb.allocationUnit")).toBe("dollar");

        first.unmount();
        renderModal();
        expect(screen.getByRole("tab", { name: "S$" })).toHaveAttribute(
            "aria-selected",
            "true",
        );
        expect(
            screen.getByTestId(`cat-dollar-input-${foodCat.id}`),
        ).toBeInTheDocument();
    });

    it("falls back to % when storage is unavailable", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        renderModal();
        expect(screen.getByRole("tab", { name: "%" })).toHaveAttribute(
            "aria-selected",
            "true",
        );
        expect(() =>
            fireEvent.click(screen.getByRole("tab", { name: "S$" })),
        ).not.toThrow();
    });

    it("groups rows into Spendable and Set Aside with % subtotals and pins Buffer last", () => {
        renderModal();

        const spendable = screen.getByTestId("group-spendable");
        const setAside = screen.getByTestId("group-set-aside");
        expect(within(spendable).getByLabelText(/food/i)).toBeInTheDocument();
        expect(within(setAside).queryByLabelText(/food/i)).toBeNull();

        const expected = (group: "spendable" | "allocation") =>
            parseFloat(
                mockCategories
                    .filter(
                        (c) =>
                            c.group === group &&
                            c.name.toLowerCase() !== "buffer" &&
                            (!c.member_id || c.member_id === profile.owner_id),
                    )
                    .reduce(
                        (acc, c) =>
                            acc +
                            (allocations.find((a) => a.category_id === c.id)
                                ?.target_percentage ?? 0) *
                                100,
                        0,
                    )
                    .toFixed(2),
            );
        expect(screen.getByTestId("subtotal-spendable")).toHaveTextContent(
            `${expected("spendable")}%`,
        );
        expect(screen.getByTestId("subtotal-set-aside")).toHaveTextContent(
            `${expected("allocation")}%`,
        );

        // Buffer is the last row of the list
        const list = screen.getByTestId("allocation-list");
        expect(list.lastElementChild).toContainElement(
            screen.getByTestId("buffer-value"),
        );
    });

    it("does not render the Locked badge, Presets button or toolbar tooltip", () => {
        renderModal();
        fireEvent.click(screen.getByTestId(`lock-${foodCat.id}`));

        expect(screen.queryByText("Locked")).toBeNull();
        expect(screen.queryByRole("button", { name: /^presets$/i })).toBeNull();
        expect(
            screen.queryByRole("button", {
                name: /category lock explanation/i,
            }),
        ).toBeNull();
    });

    it("edits a category from the actions menu", async () => {
        renderModal();

        const row = screen.getByTestId(`alloc-row-${foodCat.id}`);
        fireEvent.click(
            within(row).getByRole("button", { name: "Category actions" }),
        );
        fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));

        expect(
            await screen.findByText(`Edit Category: ${foodCat.name}`),
        ).toBeInTheDocument();
    });

    it("asks for confirmation from the actions menu before deleting", async () => {
        const deleteSpy = vi
            .spyOn(financeService, "deleteCategory")
            .mockResolvedValue();
        vi.spyOn(financeService, "getCategories").mockResolvedValue(
            mockCategories.filter((c) => c.id !== foodCat.id),
        );
        renderModal();

        const row = screen.getByTestId(`alloc-row-${foodCat.id}`);
        fireEvent.click(
            within(row).getByRole("button", { name: "Category actions" }),
        );
        fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));

        expect(deleteSpy).not.toHaveBeenCalled();
        const confirm = within(row).getByRole("button", { name: "Delete" });
        await act(async () => {
            fireEvent.click(confirm);
        });
        await waitFor(() => expect(deleteSpy).toHaveBeenCalled());
        expect(deleteSpy.mock.calls[0][0]).toBe(foodCat.id);
    });

    it("offers Restore presets inside the Add drawer", () => {
        renderModal();
        fireEvent.click(screen.getByRole("button", { name: "Add category" }));

        expect(
            screen.getByRole("button", { name: /restore presets/i }),
        ).toBeInTheDocument();
    });

    it("shows Presets as a primary action in the empty state", () => {
        renderModal({ categories: [] });

        const empty = screen.getByText("No Categories").parentElement!;
        expect(
            within(empty).getByRole("button", { name: /use presets/i }),
        ).toBeInTheDocument();
        expect(
            within(empty).getByRole("button", { name: /add category/i }),
        ).toBeInTheDocument();
    });
});

describe("BudgetEditorModal income tab and cross-tab validation", () => {
    beforeEach(() => {
        window.localStorage.removeItem("bb.allocationUnit");
        vi.restoreAllMocks();
    });

    it("renders the income waterfall with disposable pool", () => {
        renderModal({ initialTaxes: 150, initialInsurance: 350 });
        fireEvent.click(screen.getByRole("tab", { name: /income/i }));

        expect(screen.getByText("Fixed deductions")).toBeInTheDocument();
        expect(screen.getByTestId("manage-recurring-link")).toBeInTheDocument();
        expect(screen.getByTestId("readonly-monthly-taxes")).toHaveTextContent(
            /150\.00/,
        );
        expect(
            screen.getByTestId("readonly-monthly-insurance"),
        ).toHaveTextContent(/350\.00/);
        // 6000 gross, 20% CPF, 150 taxes, 350 insurance
        expect(screen.getByTestId("waterfall-disposable")).toHaveTextContent(
            /4,?300\.00/,
        );
    });

    it("jumps to Income, focuses Gross, and flags the tab when Save finds it invalid", async () => {
        const updateSpy = vi.spyOn(financeService, "updateBaseProfile");
        renderModal();

        // Break gross on the Income tab, then return to Allocations
        fireEvent.click(screen.getByRole("tab", { name: /income/i }));
        fireEvent.change(screen.getByLabelText(/gross salary/i, { selector: "input" }), {
            target: { value: "0" },
        });
        fireEvent.click(screen.getByRole("tab", { name: /allocations/i }));
        expect(screen.queryByRole("img", { name: "Has errors" })).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

        await waitFor(() =>
            expect(
                screen.getByRole("tab", { name: /income/i }),
            ).toHaveAttribute("aria-selected", "true"),
        );
        expect(screen.getAllByText("Enter a salary").length).toBeGreaterThan(0);
        expect(
            screen.getByLabelText(/gross salary/i, { selector: "input" }),
        ).toHaveFocus();
        expect(
            within(screen.getByRole("tab", { name: /income/i })).getByRole(
                "img",
                { name: "Has errors" },
            ),
        ).toBeInTheDocument();
        expect(updateSpy).not.toHaveBeenCalled();

        // Fixing the field clears the dot
        fireEvent.change(screen.getByLabelText(/gross salary/i, { selector: "input" }), {
            target: { value: "6000" },
        });
        expect(screen.queryByRole("img", { name: "Has errors" })).toBeNull();
    });
});

describe("BudgetPage member switcher", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    const openEditor = async () => {
        await waitFor(() =>
            expect(
                screen.getAllByRole("button", { name: /edit budget/i }).length,
            ).toBeGreaterThan(0),
        );
        fireEvent.click(
            screen.getAllByRole("button", { name: /edit budget/i })[0],
        );
        return screen.findByRole("dialog");
    };

    it("shows member chips in the household perspective", async () => {
        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="household">
                    <BudgetPage />
                </HouseholdProvider>,
            );
        });
        await openEditor();

        expect(
            await screen.findByRole("group", { name: "Member" }),
        ).toBeInTheDocument();
    });

    it("hides member chips in a member perspective", async () => {
        await act(async () => {
            render(
                <HouseholdProvider initialPerspective="mem-00000000-0011">
                    <BudgetPage />
                </HouseholdProvider>,
            );
        });
        await openEditor();

        expect(screen.queryByRole("group", { name: "Member" })).toBeNull();
    });
});
