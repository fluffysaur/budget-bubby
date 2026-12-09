import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AddRecurringModal } from "../AddRecurringModal";

vi.mock("../../../context/HouseholdContext", () => ({
    useOptionalHousehold: () => ({
        members: [{ id: "m1", name: "Alex" }],
        activeMember: { id: "m1", name: "Alex" },
        perspective: "personal",
        isMockMode: false,
    }),
}));

function renderModal() {
    const onSave = vi.fn();
    render(<AddRecurringModal isOpen onClose={() => {}} onSave={onSave} />);
    return { onSave };
}

describe("AddRecurringModal inline errors", () => {
    it("shows each error under its field instead of one banner", () => {
        const { onSave } = renderModal();
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        const name = screen.getByLabelText("Name *");
        expect(name).toHaveAttribute("aria-invalid", "true");
        expect(name).toHaveAccessibleDescription("Name is required.");
        expect(screen.getByLabelText("Amount *")).toHaveAccessibleDescription(
            "Valid amount is required.",
        );
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(onSave).not.toHaveBeenCalled();
    });

    it("clears a field's error as it is edited", () => {
        renderModal();
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        const name = screen.getByLabelText("Name *");
        fireEvent.change(name, { target: { value: "Gym" } });

        expect(name).not.toHaveAttribute("aria-invalid");
        expect(screen.getByLabelText("Amount *")).toHaveAttribute(
            "aria-invalid",
            "true",
        );
    });
});
