import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { Bubby } from "../Bubby";
import { BubbyEgg } from "../BubbyEgg";
import { BubbyPair, MemberBubby } from "../MemberBubby";
import { BubbyProvider } from "../../../context/BubbyContext";
import { AccountCard } from "../../accounts/AccountCard";
import { ExpenseRow } from "../../expenses/ExpenseRow";
import { ExpenseFormFields } from "../../expenses/ExpenseFormFields";
import { DeleteExpenseModal } from "../../expenses/DeleteExpenseModal";
import { BudgetEditorModal } from "../../budget/BudgetEditorModal";
import { RecurringTable } from "../../recurring/RecurringTable";
import { memberToSelectOption } from "../../ui/dropdown/selectOptionBuilders";
import { mockMembers } from "../../../data/mockSeedData";
import { SCARF_COLOURS } from "../../../lib/personalColours";
import type { ExpenseFormDraft } from "../../../lib/expenseFormDraft";
import type { UseBubbyResult } from "../../../hooks/useBubby";
import type {
    Account,
    BaseBudgetProfile,
    Category,
    Expense,
    HouseholdMember,
    RecurringItem,
} from "../../../types/finance";

const MEMBER_ALEX: HouseholdMember = {
    id: "mem-1",
    household_id: "hh-1",
    display_name: "Alex",
    role: "owner",
    avatar_url: "👨",
};

const MEMBER_SAM: HouseholdMember = {
    id: "mem-2",
    household_id: "hh-1",
    display_name: "Sam",
    role: "member",
    avatar_url: "👩",
};

const MEMBERS = [MEMBER_ALEX, MEMBER_SAM];

function makeBubbyContext(
    overrides: Partial<UseBubbyResult> = {},
): UseBubbyResult {
    return {
        isReady: true,
        isMemberLoading: false,
        weeklyQuestsReady: true,
        monthlyQuestsReady: true,
        body: "chubby",
        mood: "rumbly",
        condition: {
            nourishment: 0.7,
            fitness: 0.2,
            body: "chubby",
            mood: "rumbly",
            daysSinceFed: 3,
            fedToday: new Set(),
        },
        reaction: null,
        penguins: [
            {
                member: MEMBER_ALEX,
                isMe: true,
                condition: {
                    nourishment: 0.7,
                    fitness: 0.2,
                    body: "chubby",
                    mood: "rumbly",
                    daysSinceFed: 3,
                    fedToday: new Set(),
                },
                body: "chubby",
                mood: "rumbly",
                reaction: null,
                scarf: SCARF_COLOURS.lilac,
                sleepy: false,
                hatched: true,
            },
            {
                member: MEMBER_SAM,
                isMe: false,
                condition: {
                    nourishment: 0.1,
                    fitness: 0.8,
                    body: "lean",
                    mood: "teary",
                    daysSinceFed: 5,
                    fedToday: new Set(),
                },
                body: "lean",
                mood: "teary",
                reaction: null,
                scarf: SCARF_COLOURS.honey,
                sleepy: false,
                hatched: false,
            },
        ],
        sleepy: false,
        fedToday: new Set(),
        dailyQuests: [],
        weeklyQuests: [],
        monthlyQuests: [],
        snacks: [],
        me: MEMBER_ALEX,
        partner: MEMBER_SAM,
        members: MEMBERS,
        today: "2026-09-20",
        minutes: 600,
        checkinMinutes: 1080,
        pet: vi.fn(),
        hatched: true,
        onboardingQuests: [
            { id: "budget", label: "Budget", description: "", done: true },
            { id: "account", label: "Account", description: "", done: false },
        ],
        hatch: vi.fn(),
        ...overrides,
    };
}

describe("MemberBubby & Bubby avatar sizing", () => {
    it("disables idle and blink animations on Bubby at avatar sizes (mini, xs)", () => {
        const { container, rerender } = render(
            <Bubby size="mini" idle mood="rumbly" />,
        );
        let svg = container.querySelector("svg.bubby")!;
        expect(svg).not.toHaveAttribute("data-idle");
        expect(svg).not.toHaveAttribute("data-blink");

        rerender(<Bubby size="xs" idle mood="rumbly" />);
        svg = container.querySelector("svg.bubby")!;
        expect(svg).not.toHaveAttribute("data-idle");
        expect(svg).not.toHaveAttribute("data-blink");

        rerender(<Bubby size="md" idle mood="rumbly" />);
        svg = container.querySelector("svg.bubby")!;
        expect(svg).toHaveAttribute("data-idle", "");
        expect(svg).toHaveAttribute("data-blink", "");
    });

    it("disables ready wobble on BubbyEgg at avatar sizes (mini, xs)", () => {
        const { container, rerender } = render(
            <BubbyEgg size="mini" cracks={4} />,
        );
        expect(container.querySelector("svg.bubby-egg")).not.toHaveAttribute(
            "data-wobble",
        );

        rerender(<BubbyEgg size="md" cracks={4} />);
        expect(container.querySelector("svg.bubby-egg")).toHaveAttribute(
            "data-wobble",
            "true",
        );
    });

    it("renders live body, mood, scarf, and unhatched BubbyEgg from BubbyProvider", () => {
        const ctx = makeBubbyContext();
        const { container } = render(
            <BubbyProvider value={ctx}>
                <MemberBubby member={MEMBER_ALEX} members={MEMBERS} />
                <MemberBubby member={MEMBER_SAM} members={MEMBERS} />
            </BubbyProvider>,
        );

        const alexSvg = container.querySelector("svg.bubby");
        expect(alexSvg).toHaveAttribute("data-body", "chubby");
        expect(alexSvg).toHaveAttribute("data-mood", "rumbly");
        expect(
            alexSvg?.querySelector(`[data-scarf="${SCARF_COLOURS.lilac}"]`),
        ).toBeInTheDocument();

        const samEgg = container.querySelector("svg.bubby-egg");
        expect(samEgg).toBeInTheDocument();
    });

    it("retains <img> support only for explicit http://, https://, or / URLs", () => {
        const ctx = makeBubbyContext();
        const urlMember: HouseholdMember = {
            ...MEMBER_ALEX,
            avatar_url: "https://example.com/alex.png",
        };
        const { container } = render(
            <BubbyProvider value={ctx}>
                <MemberBubby member={urlMember} members={MEMBERS} />
                <MemberBubby
                    member={{ ...MEMBER_ALEX, avatar_url: "👤" }}
                    members={MEMBERS}
                />
            </BubbyProvider>,
        );
        const imgs = container.querySelectorAll("img");
        expect(imgs).toHaveLength(1);
        expect(imgs[0]).toHaveAttribute("src", "https://example.com/alex.png");
        expect(container.querySelectorAll("svg.bubby")).toHaveLength(1);
    });

    it("renders BubbyPair with both household members' live Bubbies", () => {
        const ctx = makeBubbyContext();
        const { container } = render(
            <BubbyProvider value={ctx}>
                <BubbyPair members={MEMBERS} label="Joint" />
            </BubbyProvider>,
        );
        expect(screen.getByRole("img", { name: "Joint" })).toBeInTheDocument();
        expect(container.querySelector("svg.bubby")).toBeInTheDocument();
        expect(container.querySelector("svg.bubby-egg")).toBeInTheDocument();
    });

    it("clears emoji avatar_url values in mockSeedData", () => {
        for (const member of mockMembers) {
            expect(member.avatar_url).toBeNull();
        }
    });
});

describe("Bubby member avatars across components", () => {
    it("renders BubbyPair in AccountCard for joint accounts", () => {
        const jointAcc: Account = {
            id: "acc-j",
            household_id: "hh-1",
            owner_id: "mem-1",
            name: "Joint Savings",
            type: "Cash",
            balance: 5000,
            currency: "SGD",
            is_joint: true,
        };
        const { container } = render(
            <BubbyProvider value={makeBubbyContext()}>
                <AccountCard account={jointAcc} />
            </BubbyProvider>,
        );
        expect(screen.getAllByText("Joint").length).toBeGreaterThan(0);
        expect(container.querySelector("svg.bubby")).toBeInTheDocument();
    });

    it("renders payer Bubby inside AvatarDot in ExpenseRow", () => {
        const expense: Expense = {
            id: "exp-1",
            household_id: "hh-1",
            payer_id: "mem-1",
            category_id: "cat-1",
            date: "2026-09-20",
            item: "Lunch",
            amount: 12,
            is_shared: false,
            split_ratio: 0,
            settled: true,
        };
        const { container } = render(
            <LazyMotion features={domAnimation}>
                <BubbyProvider value={makeBubbyContext()}>
                    <ExpenseRow
                        expense={expense}
                        payer={MEMBER_ALEX}
                        filterTags={[]}
                        onOpen={vi.fn()}
                    />
                </BubbyProvider>
            </LazyMotion>,
        );
        expect(container.textContent).not.toContain("👨");
        expect(container.querySelector("svg.bubby")).toBeInTheDocument();
    });

    it("renders Personal, Shared, and Payer Bubbies in ExpenseFormFields without emojis", () => {
        const categories: Category[] = [
            {
                id: "cat-1",
                household_id: "hh-1",
                name: "Food",
                color: "#F59E0B",
                icon: "utensils",
                is_system: true,
                group: "spendable",
            },
        ];
        const draft: ExpenseFormDraft = {
            amount: 10,
            currencyCode: "SGD",
            item: "Lunch",
            categoryId: "cat-1",
            categoryManuallySelected: false,
            isGoalSpend: false,
            selectedGoalId: "",
            payerId: "mem-1",
            isShared: true,
            splitRatio: 0.5,
            date: "2026-09-20",
            time: "12:00",
            remarks: "",
            tags: [],
        };
        const { container } = render(
            <BubbyProvider value={makeBubbyContext()}>
                <ExpenseFormFields
                    draft={draft}
                    onChange={vi.fn()}
                    categories={categories}
                    members={MEMBERS}
                    goals={[]}
                />
            </BubbyProvider>,
        );
        expect(container.textContent).not.toContain("👤");
        expect(container.textContent).not.toContain("👥");
        expect(container.textContent).not.toContain("👨");
        expect(container.textContent).not.toContain("👩");
        expect(
            container.querySelectorAll("svg.bubby").length,
        ).toBeGreaterThanOrEqual(3);
    });

    it("renders payer Bubby in DeleteExpenseModal instead of emoji", () => {
        const expense: Expense = {
            id: "exp-1",
            household_id: "hh-1",
            payer_id: "mem-1",
            category_id: "cat-1",
            date: "2026-09-20",
            item: "Coffee",
            amount: 5,
            is_shared: false,
            split_ratio: 0,
            settled: true,
        };
        render(
            <LazyMotion features={domAnimation}>
                <BubbyProvider value={makeBubbyContext()}>
                    <DeleteExpenseModal
                        isOpen={true}
                        onClose={vi.fn()}
                        expense={expense}
                        categories={[]}
                        members={MEMBERS}
                        deleteMutation={
                            { isPending: false, mutateAsync: vi.fn() } as never
                        }
                    />
                </BubbyProvider>
            </LazyMotion>,
        );
        const dialog = screen.getByRole("dialog");
        expect(dialog.textContent).not.toContain("👨");
        expect(dialog.textContent).not.toContain("👤");
        expect(dialog.querySelector("svg.bubby")).toBeInTheDocument();
    });

    it("renders member Bubbies in BudgetEditorModal member switcher", () => {
        const profile: BaseBudgetProfile = {
            id: "bp-1",
            household_id: "hh-1",
            owner_id: "mem-1",
            gross_salary: 5000,
            cpf_employee_rate: 0.2,
            tithing_enabled: false,
        };
        render(
            <LazyMotion features={domAnimation}>
                <BubbyProvider value={makeBubbyContext()}>
                    <BudgetEditorModal
                        isOpen={true}
                        onClose={vi.fn()}
                        profile={profile}
                        allocations={[]}
                        categories={[]}
                        members={MEMBERS}
                        showMemberSwitcher
                    />
                </BubbyProvider>
            </LazyMotion>,
        );
        const dialog = screen.getByRole("dialog");
        expect(dialog.querySelector("svg.bubby")).toBeInTheDocument();
        expect(dialog.querySelector("svg.bubby-egg")).toBeInTheDocument();
    });

    it("renders member and Joint Bubbies in RecurringTable without emojis", () => {
        const items: RecurringItem[] = [
            {
                id: "rec-1",
                household_id: "hh-1",
                owner_id: "mem-1",
                type: "subscription",
                name: "Music",
                amount: 10,
                frequency: "monthly",
                monthly_amortized_amount: 10,
            },
            {
                id: "rec-2",
                household_id: "hh-1",
                owner_id: "household",
                type: "bill",
                name: "Utilities",
                amount: 100,
                frequency: "monthly",
                monthly_amortized_amount: 100,
            },
        ];
        const { container } = render(
            <LazyMotion features={domAnimation}>
                <BubbyProvider value={makeBubbyContext()}>
                    <RecurringTable recurringItems={items} />
                </BubbyProvider>
            </LazyMotion>,
        );
        expect(container.textContent).not.toContain("👨");
        expect(container.textContent).not.toContain("👩");
        expect(container.textContent).not.toContain("👥");
        expect(screen.getAllByText("Joint").length).toBeGreaterThan(0);
        expect(
            container.querySelectorAll("svg.bubby").length,
        ).toBeGreaterThanOrEqual(2);
    });

    it("renders Bubby AvatarDot in memberToSelectOption", () => {
        const option = memberToSelectOption(MEMBER_ALEX, 0, MEMBERS);
        const { container } = render(<>{option.icon}</>);
        expect(container.querySelector("svg.bubby")).toBeInTheDocument();
        expect(container.textContent).not.toContain("👨");
    });
});
