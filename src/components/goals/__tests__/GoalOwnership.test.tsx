import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { GoalCard } from "../GoalCard";
import { AddEditGoalModal } from "../AddEditGoalModal";
import { financeService } from "../../../services/financeService";
import { mockMembers } from "../../../data/mockSeedData";
import type { SavingsGoal } from "../../../types/finance";

vi.mock("../../../hooks/useMoneyMask", () => ({
    useMoneyMask: () => (text: string) => text,
}));

const [alex, sam] = mockMembers;

const goal: SavingsGoal = {
    id: "goal-1",
    household_id: "hh-1",
    title: "Renovation",
    target_amount: 160000,
    target_date: "2027-12-01",
    emoji: "🏠",
    status: "on_track",
    owner_id: null,
};

function wrap(ui: React.ReactElement) {
    return render(
        <LazyMotion features={domAnimation} strict>
            {ui}
        </LazyMotion>,
    );
}

describe("GoalCard ownership", () => {
    it("shows the owner avatar on an individual goal", () => {
        wrap(
            <GoalCard
                goal={{ ...goal, owner_id: sam.id }}
                owner={sam}
                members={mockMembers}
            />,
        );
        expect(screen.getByLabelText("Sam's goal")).toBeInTheDocument();
    });

    it("has no owner avatar on a household goal", () => {
        wrap(<GoalCard goal={goal} members={mockMembers} />);
        expect(screen.queryByLabelText(/'s goal/)).not.toBeInTheDocument();
    });

    it("captions the member's share of a household goal", () => {
        wrap(
            <GoalCard
                goal={goal}
                share={{ pct: 60, householdTarget: 160000, spent: 0 }}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: "Renovation" }));
        const caption = screen.getByTestId("goal-share-caption");
        expect(caption).toHaveTextContent("Your 60% of");
        expect(caption).toHaveTextContent("160,000");
    });

    it("shows no caption without a share", () => {
        wrap(<GoalCard goal={goal} />);
        fireEvent.click(screen.getByRole("button", { name: "Renovation" }));
        expect(
            screen.queryByTestId("goal-share-caption"),
        ).not.toBeInTheDocument();
    });
});

describe("AddEditGoalModal owner and split", () => {
    let addSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        addSpy = vi
            .spyOn(financeService, "addGoal")
            .mockResolvedValue({ ...goal, id: "new" });
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const fill = () => {
        fireEvent.change(screen.getByLabelText(/Goal Title/i), {
            target: { value: "Reno" },
        });
        fireEvent.change(screen.getByLabelText(/^Target \*/i), {
            target: { value: "1000" },
        });
    };

    it("sends a household goal with the chosen split", async () => {
        render(
            <AddEditGoalModal
                isOpen
                onClose={() => {}}
                members={mockMembers}
            />,
        );
        fill();
        expect(screen.getByTestId("goal-split")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Alex share"), {
            target: { value: "60" },
        });
        const split = screen.getByTestId("goal-split");
        expect(within(split).getByText("60%")).toBeInTheDocument();
        expect(within(split).getByText("40%")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Create/i }));
        await waitFor(() =>
            expect(addSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    owner_id: null,
                    member_splits: { [alex.id]: 60, [sam.id]: 40 },
                }),
            ),
        );
    });

    it("resets to 50/50 with no stored split", async () => {
        render(
            <AddEditGoalModal
                isOpen
                onClose={() => {}}
                members={mockMembers}
            />,
        );
        fill();
        fireEvent.change(screen.getByLabelText("Alex share"), {
            target: { value: "70" },
        });
        fireEvent.click(screen.getByRole("button", { name: "50/50" }));
        fireEvent.click(screen.getByRole("button", { name: /Create/i }));
        await waitFor(() =>
            expect(addSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    owner_id: null,
                    member_splits: null,
                }),
            ),
        );
    });

    it("sends an individual goal without a split", async () => {
        render(
            <AddEditGoalModal
                isOpen
                onClose={() => {}}
                members={mockMembers}
            />,
        );
        fill();
        fireEvent.click(screen.getByRole("tab", { name: /Sam/ }));
        expect(screen.queryByTestId("goal-split")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Create/i }));
        await waitFor(() =>
            expect(addSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    owner_id: sam.id,
                    member_splits: null,
                }),
            ),
        );
    });

    it("defaults the owner to the active perspective", () => {
        render(
            <AddEditGoalModal
                isOpen
                onClose={() => {}}
                members={mockMembers}
                defaultOwnerId={sam.id}
            />,
        );
        expect(screen.getByRole("tab", { name: /Sam/ })).toHaveAttribute(
            "aria-selected",
            "true",
        );
        expect(screen.queryByTestId("goal-split")).not.toBeInTheDocument();
    });

    it("hides the picker and split for a solo household", () => {
        render(<AddEditGoalModal isOpen onClose={() => {}} members={[alex]} />);
        expect(
            screen.queryByRole("navigation", { name: "Goal owner" }),
        ).not.toBeInTheDocument();
        expect(screen.queryByTestId("goal-split")).not.toBeInTheDocument();
    });
});
