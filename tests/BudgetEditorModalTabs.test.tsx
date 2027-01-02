/**
 * Edit Budget modal redesign: tabs, member chips, tap-to-open rows,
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

const openRow = (id: string) =>
    fireEvent.click(screen.getByTestId(`alloc-open-${id}`));

describe("BudgetEditorModal tabs and header", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("opens on Categories and switches to Income", () => {
        renderModal();

        const allocTab = screen.getByRole("tab", { name: /categories/i });
        const incomeTab = screen.getByRole("tab", { name: /income/i });
        expect(allocTab).toHaveAttribute("aria-selected", "true");
        expect(
            screen.getByRole("tabpanel", { name: "Categories" }),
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
        vi.restoreAllMocks();
    });

    it("opens one row at a time", () => {
        renderModal();
        const lifestyle = mockCategories.find((c) => c.name === "Lifestyle")!;
        expect(screen.queryByRole("slider")).toBeNull();

        openRow(foodCat.id);
        expect(screen.getAllByRole("slider")).toHaveLength(1);
        expect(screen.getByTestId(`slider-${foodCat.id}`)).toBeVisible();

        openRow(lifestyle.id);
        expect(screen.getAllByRole("slider")).toHaveLength(1);
        expect(screen.getByTestId(`slider-${lifestyle.id}`)).toBeVisible();

        openRow(lifestyle.id);
        expect(screen.queryByRole("slider")).toBeNull();
    });

    it("groups rows into Spend and Set aside with % subtotals and pins Buffer last", () => {
        renderModal();

        const spendable = screen.getByTestId("group-spend");
        const setAside = screen.getByTestId("group-set-aside");
        expect(within(spendable).getByText("Food")).toBeInTheDocument();
        expect(within(setAside).queryByText("Food")).toBeNull();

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
        expect(screen.getByTestId("subtotal-spend")).toHaveTextContent(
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

    it("locks and unlocks from the actions menu", () => {
        renderModal();
        openRow(foodCat.id);
        const pick = (name: string) => {
            fireEvent.click(
                screen.getByRole("button", { name: "Category actions" }),
            );
            fireEvent.click(screen.getByRole("menuitem", { name }));
        };
        pick("Lock");
        expect(screen.getByLabelText("Locked")).toBeInTheDocument();
        pick("Unlock");
        expect(screen.queryByLabelText("Locked")).toBeNull();
    });

    it("edits a category from the actions menu", async () => {
        renderModal();

        openRow(foodCat.id);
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
        // Only a category nobody used offers Delete
        vi.spyOn(financeService, "getUnusedCategoryIds").mockResolvedValue([
            foodCat.id,
        ]);
        renderModal();

        openRow(foodCat.id);
        const row = screen.getByTestId(`alloc-row-${foodCat.id}`);
        fireEvent.click(
            within(row).getByRole("button", { name: "Category actions" }),
        );
        fireEvent.click(
            await screen.findByRole("menuitem", { name: "Delete" }),
        );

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

        // Break gross on the Income tab, then return to Categories
        fireEvent.click(screen.getByRole("tab", { name: /income/i }));
        fireEvent.change(screen.getByLabelText(/gross salary/i, { selector: "input" }), {
            target: { value: "0" },
        });
        fireEvent.click(screen.getByRole("tab", { name: /categories/i }));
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
