import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { BudgetEditorModal } from "../BudgetEditorModal";
import {
    mockCategories,
    mockBaseProfiles,
    mockBaseAllocations,
    mockMembers,
} from "../../../data/mockSeedData";

const profile = mockBaseProfiles[0];
const allocations = mockBaseAllocations.filter(
    (a) => a.profile_id === profile.id,
);

function renderModal() {
    return render(
        <BudgetEditorModal
            isOpen
            onClose={vi.fn()}
            profile={profile}
            allocations={allocations}
            categories={mockCategories}
            members={mockMembers}
        />,
    );
}

function submitWithBlankSalary() {
    fireEvent.click(screen.getByRole("tab", { name: /income/i }));
    const gross = screen.getByLabelText(/gross salary/i, { selector: "input" });
    fireEvent.change(gross, { target: { value: "" } });
    fireEvent.submit(gross.closest("form") as HTMLFormElement);
    return gross;
}

describe("BudgetEditorModal inline errors", () => {
    it("shows the salary error under the field on the Income tab", () => {
        renderModal();
        const gross = submitWithBlankSalary();

        expect(gross).toHaveAttribute("aria-invalid", "true");
        expect(gross).toHaveAccessibleDescription("Enter a salary");
        expect(screen.getByRole("tab", { name: /income/i })).toHaveAttribute(
            "aria-selected",
            "true",
        );
    });

    it("clears the salary error as it is edited", () => {
        renderModal();
        const gross = submitWithBlankSalary();

        fireEvent.change(gross, { target: { value: "6000" } });

        expect(gross).not.toHaveAttribute("aria-invalid");
    });
});
