import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { ConfirmModal } from "../src/components/ui/ConfirmModal";

const modalBody = () => document.querySelector(".overscroll-contain");
const header = () =>
    screen.getByRole("heading", { name: "Delete pool?" }).closest(".border-b");

describe("ConfirmModal - body band", () => {
    it("omits the body and header divider when there are no children or error", () => {
        render(
            <ConfirmModal
                isOpen
                onClose={vi.fn()}
                onConfirm={vi.fn()}
                title="Delete pool?"
                subtitle="Long pool name"
            />,
        );

        expect(modalBody()).toBeNull();
        expect(header()).toHaveClass("border-b-0!");
    });

    it("keeps the body and header divider when children are given", () => {
        render(
            <ConfirmModal
                isOpen
                onClose={vi.fn()}
                onConfirm={vi.fn()}
                title="Delete pool?"
            >
                <p>Linked goals will be unlinked.</p>
            </ConfirmModal>,
        );

        expect(modalBody()).toContainElement(
            screen.getByText("Linked goals will be unlinked."),
        );
        expect(header()).not.toHaveClass("border-b-0!");
    });

    it("brings the body back to show an error when confirm fails", async () => {
        render(
            <ConfirmModal
                isOpen
                onClose={vi.fn()}
                onConfirm={() => Promise.reject(new Error("Network down"))}
                title="Delete pool?"
            />,
        );

        fireEvent.click(screen.getByRole("button", { name: "Delete" }));

        expect(await screen.findByText("Network down")).toBeInTheDocument();
        expect(modalBody()).toContainElement(screen.getByText("Network down"));
        expect(header()).not.toHaveClass("border-b-0!");
    });
});
