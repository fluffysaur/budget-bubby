import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AddEditCreditCardModal } from "../AddEditCreditCardModal";

const members = [
    { id: "m1", display_name: "Alex", household_id: "h1" },
] as never;

function renderModal() {
    const onCardSaved = vi.fn();
    render(
        <AddEditCreditCardModal
            isOpen
            onClose={() => {}}
            members={members}
            defaultOwnerId="m1"
            onCardSaved={onCardSaved}
        />,
    );
    return { onCardSaved };
}

describe("AddEditCreditCardModal inline errors", () => {
    it("shows each error under its field instead of one banner", () => {
        const { onCardSaved } = renderModal();
        fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

        const name = screen.getByLabelText("Card Name *");
        expect(name).toHaveAttribute("aria-invalid", "true");
        expect(name).toHaveAccessibleDescription("Please enter a card name");
        expect(
            screen.getByLabelText("Issuing Bank"),
        ).toHaveAccessibleDescription("Enter a bank");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(onCardSaved).not.toHaveBeenCalled();
    });

    it("clears a field's error as it is edited", () => {
        renderModal();
        fireEvent.click(screen.getByRole("button", { name: "Add Card" }));

        const name = screen.getByLabelText("Card Name *");
        fireEvent.change(name, { target: { value: "Altitude" } });

        expect(name).not.toHaveAttribute("aria-invalid");
        expect(screen.getByLabelText("Issuing Bank")).toHaveAttribute(
            "aria-invalid",
            "true",
        );
    });
});
