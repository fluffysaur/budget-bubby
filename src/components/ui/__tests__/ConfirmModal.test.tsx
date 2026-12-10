import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ConfirmModal } from "../ConfirmModal";

describe("ConfirmModal error reset", () => {
    it("displays internalError on failed confirm and resets it when isOpen changes", async () => {
        const onClose = vi.fn();
        const onConfirm = vi
            .fn()
            .mockRejectedValueOnce(new Error("Delete failed"));

        const { rerender } = render(
            <ConfirmModal
                isOpen={true}
                onClose={onClose}
                onConfirm={onConfirm}
                title="Delete item"
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Delete" }));

        await waitFor(() => {
            expect(screen.getByRole("alert")).toHaveTextContent(
                "Delete failed",
            );
        });
        expect(onClose).not.toHaveBeenCalled();

        // Simulate user cancelling (isOpen -> false) and reopening (isOpen -> true)
        rerender(
            <ConfirmModal
                isOpen={false}
                onClose={onClose}
                onConfirm={onConfirm}
                title="Delete item"
            />,
        );

        rerender(
            <ConfirmModal
                isOpen={true}
                onClose={onClose}
                onConfirm={onConfirm}
                title="Delete item"
            />,
        );

        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
});
