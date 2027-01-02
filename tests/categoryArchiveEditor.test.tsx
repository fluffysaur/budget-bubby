/** Archiving and restoring a category from Edit Budget (#513). */

import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BudgetEditorModal } from "../src/components/budget/BudgetEditorModal";
import { AllocationSheet } from "../src/components/budget/AllocationSheet";
import { archiveShares } from "../src/lib/categoryArchivePlan";
import { queryClient } from "../src/lib/queryClient";
import { mockFinanceService as service } from "../src/services/mockFinanceService";
import { financeService } from "../src/services/financeService";
import { mockMembers } from "../src/data/mockSeedData";

const ALEX = mockMembers[0].id;
const SAM = mockMembers[1].id;
const FOOD = "cat-00000000-0101";
const LIFESTYLE = "cat-00000000-0102";
const TRANSPORT = "cat-00000000-0103";
const BUFFER = "cat-00000000-0107";

const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

async function renderEditor({
    owner = ALEX,
    me = ALEX,
    onClose = vi.fn(),
} = {}) {
    const categories = await service.getCategories();
    const profile = (await service.getBaseProfiles()).find(
        (p) => p.owner_id === owner,
    )!;
    const allocations = await service.getBaseAllocations(profile.id);
    const view = render(
        <BudgetEditorModal
            isOpen
            onClose={onClose}
            profile={profile}
            allocations={allocations}
            categories={categories}
            members={mockMembers}
            currentMemberId={me}
        />,
        { wrapper },
    );
    return { ...view, profile, onClose };
}

const openMenu = async (id: string) => {
    fireEvent.click(screen.getByTestId(`alloc-open-${id}`));
    fireEvent.click(screen.getByTestId(`cat-menu-${id}`));
};

const pick = async (id: string, item: "archive" | "delete") =>
    fireEvent.click(await screen.findByTestId(`cat-menu-${id}-${item}`));

const archiveButton = () =>
    within(screen.getByTestId("archive-category-sheet")).getByRole("button", {
        name: "Archive",
    });

/** Waits for the plan, picks a category for any recurring items, confirms. */
async function confirmArchive() {
    const sheet = screen.getByTestId("archive-category-sheet");
    await waitFor(() =>
        expect(
            within(sheet).queryByTestId("archive-replacement") ??
                (archiveButton().hasAttribute("disabled") ? null : sheet),
        ).not.toBeNull(),
    );
    const select = within(sheet).queryByTestId("archive-replacement");
    if (select) {
        fireEvent.click(select);
        fireEvent.click(await screen.findByRole("option", { name: "Food" }));
    }
    await act(async () => {
        fireEvent.click(archiveButton());
    });
}

const planShare = async (profileId: string, categoryId: string) =>
    (await service.getBaseAllocations(profileId)).find(
        (a) => a.category_id === categoryId,
    )?.target_percentage;

describe("Archiving from Edit Budget", () => {
    beforeEach(async () => {
        vi.restoreAllMocks();
        service.resetData();
        queryClient.clear();
    });

    afterEach(() => {
        queryClient.clear();
    });

    it("shows the saved shares before and after, not unsaved edits", async () => {
        const categories = await service.getCategories();
        const { before, after } = archiveShares(
            categories,
            [
                { category_id: LIFESTYLE, target_percentage: 0.1 },
                { category_id: BUFFER, target_percentage: 0.12 },
            ],
            LIFESTYLE,
        );
        expect(before.at(-1)?.category.id).toBe(BUFFER);
        expect(after.at(-1)?.percent).toBeCloseTo(22);
        expect(after.some((s) => s.category.id === LIFESTYLE)).toBe(false);
    });

    it("keeps unsaved shares, recalculates Buffer and survives Cancel", async () => {
        const { profile, onClose } = await renderEditor();
        // Food 15% goes to 25%, unsaved
        fireEvent.click(screen.getByTestId(`alloc-open-${FOOD}`));
        const increase = within(
            screen.getByTestId(`alloc-row-${FOOD}`),
        ).getByRole("button", { name: /^Increase/ });
        fireEvent.click(increase);
        fireEvent.click(increase);

        await openMenu(LIFESTYLE);
        await pick(LIFESTYLE, "archive");
        const changes = await screen.findByTestId("archive-changes");
        // Lifestyle 15% and Buffer 5% as saved
        expect(changes).toHaveTextContent(/Lifestyle\s*15%.*to\s*0%/);
        expect(changes).toHaveTextContent(/Buffer\s*5%.*to\s*20%/);
        expect(screen.getByText("Based on your saved budget.")).toBeVisible();
        await confirmArchive();

        await waitFor(() =>
            expect(
                screen.queryByTestId(`alloc-row-${LIFESTYLE}`),
            ).not.toBeInTheDocument(),
        );
        // 100 - 25 (unsaved Food) - the other saved 65
        expect(screen.getByTestId("buffer-value")).toHaveTextContent("10%");
        expect(screen.getByTestId("budget-total")).toHaveTextContent(
            "Buffer 10%",
        );
        expect(await planShare(profile.id, FOOD)).toBeCloseTo(0.15);
        expect(await planShare(profile.id, BUFFER)).toBeCloseTo(0.2);

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(onClose).toHaveBeenCalled();
        expect(await planShare(profile.id, FOOD)).toBeCloseTo(0.15);
        expect(await planShare(profile.id, BUFFER)).toBeCloseTo(0.2);
        expect(await planShare(profile.id, LIFESTYLE)).toBeUndefined();
    });

    it("saves the unsaved shares with the new Buffer", async () => {
        const { profile } = await renderEditor();
        fireEvent.click(screen.getByTestId(`alloc-open-${FOOD}`));
        fireEvent.click(
            within(screen.getByTestId(`alloc-row-${FOOD}`)).getByRole(
                "button",
                { name: /^Increase/ },
            ),
        );
        await openMenu(LIFESTYLE);
        await pick(LIFESTYLE, "archive");
        await confirmArchive();
        await waitFor(() =>
            expect(
                screen.queryByTestId(`alloc-row-${LIFESTYLE}`),
            ).not.toBeInTheDocument(),
        );

        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Save" }));
        });
        await waitFor(async () =>
            expect(await planShare(profile.id, FOOD)).toBeCloseTo(0.2),
        );
        expect(await planShare(profile.id, BUFFER)).toBeCloseTo(0.15);
    });

    it("needs a new category for recurring items and says who keeps it", async () => {
        const moved = vi.spyOn(financeService, "archiveCategory");
        await service.addRecurringItem({
            owner_id: ALEX,
            name: "Demo Craft Box",
            type: "subscription",
            amount: 20,
            frequency: "monthly",
            start_date: "2026-01-05",
            due_day: 5,
            category_id: LIFESTYLE,
        });
        await renderEditor();
        await openMenu(LIFESTYLE);
        await pick(LIFESTYLE, "archive");

        const sheet = await screen.findByTestId("archive-category-sheet");
        await within(sheet).findByText("Demo Craft Box");
        expect(sheet).toHaveTextContent(/Move \d+ recurring items? to/);
        expect(sheet).toHaveTextContent("Only for you");
        expect(sheet).toHaveTextContent("Sam keeps using it.");
        expect(archiveButton()).toBeDisabled();

        fireEvent.click(within(sheet).getByTestId("archive-replacement"));
        fireEvent.click(await screen.findByRole("option", { name: "Food" }));
        expect(archiveButton()).toBeEnabled();
        await act(async () => {
            fireEvent.click(archiveButton());
        });
        await waitFor(() =>
            expect(moved).toHaveBeenCalledWith({
                category_id: LIFESTYLE,
                member_id: ALEX,
                replacement_category_id: FOOD,
            }),
        );
    });

    it("says why it can't archive when the spends don't load, with Retry", async () => {
        const load = vi
            .spyOn(financeService, "getExpenses")
            .mockRejectedValue(new Error("offline"));
        await renderEditor();
        await openMenu(LIFESTYLE);
        await pick(LIFESTYLE, "archive");

        const sheet = await screen.findByTestId("archive-category-sheet");
        const retry = await within(sheet).findByRole(
            "button",
            { name: "Retry" },
            { timeout: 5000 },
        );
        expect(archiveButton()).toBeDisabled();

        load.mockRestore();
        fireEvent.click(retry);
        await waitFor(() => expect(retry).not.toBeInTheDocument());
        await confirmArchive();
        await waitFor(() => expect(sheet).not.toBeInTheDocument());
    });

    it("lists it under Archived and restores it at 0%", async () => {
        await service.archiveCategory({
            category_id: TRANSPORT,
            member_id: ALEX,
        });
        await renderEditor();
        expect(
            screen.queryByTestId(`alloc-row-${TRANSPORT}`),
        ).not.toBeInTheDocument();

        fireEvent.click(
            await screen.findByRole("button", { name: /^Archived\s*1$/ }),
        );
        expect(
            screen.getByTestId(`archived-row-${TRANSPORT}`),
        ).toHaveTextContent(/Since \w+ \d{4}/);
        await act(async () => {
            fireEvent.click(
                screen.getByRole("button", { name: "Restore Transport" }),
            );
        });

        const row = await screen.findByTestId(`alloc-row-${TRANSPORT}`);
        expect(row).toHaveTextContent("0%");
        expect(
            screen.queryByTestId("archived-categories"),
        ).not.toBeInTheDocument();
    });

    it("offers Restore when adding an archived name again", async () => {
        const add = vi.spyOn(financeService, "addCategory");
        await service.archiveCategory({
            category_id: TRANSPORT,
            member_id: ALEX,
        });
        await renderEditor();
        await screen.findByRole("button", { name: /^Archived\s*1$/ });

        fireEvent.click(screen.getByRole("button", { name: "Add category" }));
        fireEvent.change(screen.getByLabelText("Category Name"), {
            target: { value: " transport " },
        });
        fireEvent.click(
            screen.getByRole("button", { name: "Create Category" }),
        );

        expect(screen.getByText("You archived Transport.")).toBeInTheDocument();
        expect(add).not.toHaveBeenCalled();
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Restore" }));
        });
        expect(
            await screen.findByTestId(`alloc-row-${TRANSPORT}`),
        ).toBeInTheDocument();
    });

    it("offers Delete only for a category nobody used", async () => {
        const unused = await service.addCategory({ name: "Demo Unused" });
        await renderEditor();
        await openMenu(unused.id);
        expect(
            await screen.findByTestId(`cat-menu-${unused.id}-delete`),
        ).toBeInTheDocument();
        expect(
            screen.queryByTestId(`cat-menu-${unused.id}-archive`),
        ).not.toBeInTheDocument();
    });

    it("offers no Archive or Restore on the other member's plan", async () => {
        await service.archiveCategory({
            category_id: TRANSPORT,
            member_id: SAM,
        });
        await renderEditor({ owner: SAM, me: ALEX });
        await screen.findByRole("button", { name: /^Archived\s*1$/ });
        fireEvent.click(screen.getByRole("button", { name: /^Archived\s*1$/ }));
        expect(
            screen.queryByRole("button", { name: /Restore/ }),
        ).not.toBeInTheDocument();

        await openMenu(FOOD);
        await screen.findByTestId(`cat-menu-${FOOD}-edit`);
        expect(
            screen.queryByTestId(`cat-menu-${FOOD}-archive`),
        ).not.toBeInTheDocument();
    });

    it("keeps Delete while the database can't archive", async () => {
        vi.spyOn(financeService, "supportsCategoryArchives").mockResolvedValue(
            false,
        );
        await renderEditor();
        await openMenu(FOOD);
        expect(
            await screen.findByTestId(`cat-menu-${FOOD}-delete`),
        ).toBeInTheDocument();
        expect(
            screen.queryByTestId(`cat-menu-${FOOD}-archive`),
        ).not.toBeInTheDocument();
    });

    it("says a category leaving next month is archived", async () => {
        const categories = await service.getCategories();
        const food = categories.find((c) => c.id === FOOD)!;
        food.archives = [
            {
                category_id: FOOD,
                member_id: ALEX,
                from_month: "2099-01",
                restored_month: null,
                percentage: 0.15,
            },
        ];
        render(
            <AllocationSheet
                isOpen
                onClose={vi.fn()}
                categoryId={FOOD}
                details={[]}
                members={[mockMembers[0]]}
                categories={categories}
                profiles={await service.getBaseProfiles()}
                allocations={await service.getBaseAllocations()}
                selectedMonth="2098-12"
                onOpenEditor={vi.fn()}
            />,
        );
        expect(screen.getByText(/Archived since .*2099/)).toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Edit Budget" }),
        ).not.toBeInTheDocument();
    });
});
