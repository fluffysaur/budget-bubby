import { useState } from "react";
import { describe, expect, it } from "vitest";
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { DetailRows, DetailSheet } from "../src/components/ui/DetailSheet";

function Example() {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setIsOpen(true)}>
                Open
            </button>
            <DetailSheet
                isOpen={isOpen}
                onClose={() => setIsOpen(false)}
                title="Trends"
                subtitle="Oct 2026"
                footer={<button type="button">Done</button>}
            >
                <DetailRows
                    rows={[
                        { label: "Spent", value: "S$10.00" },
                        { label: "Budget", value: "S$50" },
                    ]}
                />
            </DetailSheet>
        </>
    );
}

describe("DetailSheet", () => {
    it("mounts its content only while open, named by its title", async () => {
        render(<Example />);
        expect(screen.queryByText("Spent")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Open" }));
        const sheet = await screen.findByRole("dialog", { name: "Trends" });
        expect(within(sheet).getByText("Oct 2026")).toBeInTheDocument();
        expect(
            within(sheet).getByRole("button", { name: "Done" }),
        ).toBeVisible();

        fireEvent.click(screen.getByRole("button", { name: "Close Trends" }));
        await waitFor(() =>
            expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
        );
    });

    it("lists each row as a term and its value", async () => {
        render(<Example />);
        fireEvent.click(screen.getByRole("button", { name: "Open" }));
        await screen.findByRole("dialog");
        expect(screen.getAllByRole("term").map((el) => el.textContent)).toEqual(
            ["Spent", "Budget"],
        );
        expect(
            screen.getAllByRole("definition").map((el) => el.textContent),
        ).toEqual(["S$10.00", "S$50"]);
    });
});
