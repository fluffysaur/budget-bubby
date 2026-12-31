import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { AllocationSheet, type AllocationSheetProps } from "../AllocationSheet";
import { financeService } from "../../../services/financeService";
import type {
    BaseBudgetProfile,
    BaseProfileAllocation,
    Category,
    HouseholdMember,
    MonthlyBudgetCategoryDetail,
} from "../../../types/finance";

const member = (id: string, display_name: string) =>
    ({ id, household_id: "hh-1", display_name }) as HouseholdMember;
const ALEX = member("m1", "Alex");
const SAM = member("m2", "Sam");

const category = (id: string, name: string, extra: Partial<Category> = {}) =>
    ({
        id,
        household_id: "hh-1",
        name,
        color: "#10B981",
        icon: "tag",
        is_system: false,
        group: name === "Savings" ? "allocation" : "spendable",
        ...extra,
    }) as Category;
const CATEGORIES = [
    category("food", "Food"),
    category("save", "Savings"),
    category("buf", "Buffer"),
];

// Take-home S$4,000 (Alex) and S$8,000 (Sam)
const profile = (id: string, owner: string, gross: number) =>
    ({
        id,
        household_id: "hh-1",
        owner_id: owner,
        gross_salary: gross,
        cpf_employee_rate: 0,
        tithing_enabled: true,
        updated_at: "",
    }) as BaseBudgetProfile;
const PROFILES = [profile("p1", "m1", 4000), profile("p2", "m2", 8000)];

const allocations = (profileId: string, food: number, buf: number) =>
    [
        ["food", food],
        ["save", Math.round((1 - food - buf) * 100) / 100],
        ["buf", buf],
    ].map(([c, pct]) => ({
        id: `${profileId}-${c}`,
        profile_id: profileId,
        category_id: c,
        target_percentage: pct,
    })) as BaseProfileAllocation[];
const ALLOCATIONS = [
    ...allocations("p1", 0.2, 0.1),
    ...allocations("p2", 0.1, 0.05),
];

const detail = (c: Category, allocated: number, spent = 0) =>
    ({
        id: `d-${c.id}`,
        monthly_budget_id: "mb",
        category_id: c.id,
        percentage: 0,
        allocated_amount: allocated,
        actualSpent: spent,
        category: c,
    }) as MonthlyBudgetCategoryDetail;
const DETAILS = [
    detail(CATEGORIES[0], 800, 100),
    detail(CATEGORIES[1], 2800),
    detail(CATEGORIES[2], 400),
];

const onClose = vi.fn();
const onOpenEditor = vi.fn();
const onSaved = vi.fn();

function open(props: Partial<AllocationSheetProps> = {}) {
    return render(
        <AllocationSheet
            isOpen
            onClose={onClose}
            categoryId="food"
            details={DETAILS}
            members={[ALEX]}
            categories={CATEGORIES}
            profiles={PROFILES}
            allocations={ALLOCATIONS}
            selectedMonth="2099-01"
            onOpenEditor={onOpenEditor}
            onSaved={onSaved}
            {...props}
        />,
    );
}

const editor = (id = "m1") =>
    within(screen.getByTestId(`allocation-editor-${id}`));
const input = (id?: string) => editor(id).getByRole("textbox");
const type = (value: string, id?: string) =>
    fireEvent.change(input(id), { target: { value } });
const plus = () => editor().getByRole("button", { name: /Increase/ });
const minus = () => editor().getByRole("button", { name: /Decrease/ });
const done = () => screen.getByRole("button", { name: "Done" });

describe("AllocationSheet", () => {
    let save: ReturnType<typeof vi.spyOn>;
    let saveMonth: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.restoreAllMocks();
        vi.clearAllMocks();
        save = vi
            .spyOn(financeService, "updateBaseProfile")
            .mockResolvedValue();
        saveMonth = vi
            .spyOn(financeService, "updateMonthlyBudget")
            .mockResolvedValue();
        vi.spyOn(financeService, "getMonthlyBudget").mockResolvedValue({
            budget: { id: "mb-1" },
        } as Awaited<ReturnType<typeof financeService.getMonthlyBudget>>);
    });

    it("moves Buffer in 5% steps and saves once on Done", async () => {
        open();
        expect(input()).toHaveValue("800");
        expect(editor().getByText("20%")).toBeInTheDocument();
        fireEvent.click(plus());
        fireEvent.click(minus());
        fireEvent.click(plus());
        // 25% of S$4,000, with Buffer down from 10% to 5%
        expect(input()).toHaveValue("1,000");
        expect(editor().getByText("5%")).toBeInTheDocument();
        expect(editor().getByText("S$200.00")).toBeInTheDocument();
        // S$1,000 less the S$100 already spent
        expect(
            screen.getByText("Left").nextElementSibling,
        ).toHaveTextContent("S$900.00");
        expect(save).not.toHaveBeenCalled();

        fireEvent.click(done());
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(save).toHaveBeenCalledTimes(1);
        const [savedProfile, rows] = save.mock.calls[0] as [
            BaseBudgetProfile,
            BaseProfileAllocation[],
        ];
        expect(savedProfile).toMatchObject({ id: "p1", gross_salary: 4000 });
        expect(
            Object.fromEntries(
                rows.map((r) => [r.category_id, r.target_percentage]),
            ),
        ).toEqual({ food: 0.25, save: 0.7, buf: 0.05 });
        expect(saveMonth).toHaveBeenCalledWith(
            expect.objectContaining({ id: "mb-1", gross_salary: 4000 }),
        );
        expect(onSaved).toHaveBeenCalled();
    });

    it("stops + when Buffer is empty and links to the full editor", () => {
        open();
        expect(
            screen.queryByRole("button", { name: /Move from another/ }),
        ).not.toBeInTheDocument();
        type("1195");
        fireEvent.click(plus());
        expect(input()).toHaveValue("1,200");
        expect(editor().getByText("S$0.00")).toBeInTheDocument();
        expect(plus()).toBeDisabled();
        expect(done()).toBeEnabled();

        fireEvent.click(
            screen.getByRole("button", { name: /Move from another/ }),
        );
        expect(onClose).toHaveBeenCalled();
        expect(onOpenEditor).toHaveBeenCalledWith("m1");
    });

    it("won't save a typed amount Buffer can't cover", () => {
        open();
        type("1250");
        expect(editor().getByText("S$50.00")).toBeInTheDocument();
        expect(editor().getByText(/short/)).toBeInTheDocument();
        expect(done()).toBeDisabled();
        fireEvent.submit(input().closest("form")!);
        expect(save).not.toHaveBeenCalled();
    });

    it("just closes when nothing changed", () => {
        open();
        fireEvent.click(done());
        expect(onClose).toHaveBeenCalled();
        expect(save).not.toHaveBeenCalled();
    });

    it("shows one amount per person in Combined and saves only who changed", async () => {
        open({ members: [ALEX, SAM] });
        expect(input("m1")).toHaveValue("800");
        expect(input("m2")).toHaveValue("800");
        type("900", "m2");
        // Sam's own Buffer: S$400 - S$100. Alex's stays S$400.
        expect(editor("m2").getByText("S$300.00")).toBeInTheDocument();
        expect(editor("m1").getByText("S$400.00")).toBeInTheDocument();

        fireEvent.click(done());
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(save).toHaveBeenCalledTimes(1);
        expect(save.mock.calls[0][0]).toMatchObject({ id: "p2" });
    });

    it("stays open when the second save fails, and retries only that one", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        save.mockResolvedValueOnce(undefined).mockRejectedValueOnce(
            new Error("Offline"),
        );
        open({ members: [ALEX, SAM] });
        type("810", "m1");
        type("810", "m2");
        fireEvent.click(done());
        expect(await screen.findByText("Offline")).toBeInTheDocument();
        expect(onClose).not.toHaveBeenCalled();

        fireEvent.click(done());
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(
            save.mock.calls.map((c: unknown[]) => (c[0] as BaseBudgetProfile).id),
        ).toEqual(["p1", "p2", "p2"]);
    });

    it("leaves out people who can't use a personal category", () => {
        const gym = category("gym", "Gym", { member_id: "m2" });
        open({
            members: [ALEX, SAM],
            categoryId: "gym",
            categories: [...CATEGORIES, gym],
            details: [...DETAILS, detail(gym, 0)],
        });
        expect(
            screen.queryByTestId("allocation-editor-m1"),
        ).not.toBeInTheDocument();
        expect(input("m2")).toHaveValue("0");
    });

    it.each([
        ["Buffer", { categoryId: "buf" }],
        ["a past month", { readOnly: true }],
    ])("is view-only for %s", (_, props) => {
        open(props);
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Done" }),
        ).not.toBeInTheDocument();
        expect(screen.getByText("Budget")).toBeInTheDocument();
    });

    it("points to the full editor when there is no Buffer category", () => {
        open({ categories: CATEGORIES.slice(0, 2) });
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(screen.getByText(/Add a Buffer category/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Edit Budget" }));
        expect(onOpenEditor).toHaveBeenCalledWith("m1");
    });

    it("points to the full editor when no budget is saved yet", () => {
        open({ allocations: [] });
        expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
        expect(screen.getByText("Set up a budget first.")).toBeInTheDocument();
    });
});
