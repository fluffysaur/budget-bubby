import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActionStrip, ActionStripButton } from "../ActionStrip";

describe("ActionStrip", () => {
    it("shows a count only when something is on", () => {
        const { rerender } = render(
            <ActionStripButton icon={<svg />} count={0}>
                Filter
            </ActionStripButton>,
        );
        expect(screen.getByRole("button")).toHaveTextContent(/^Filter$/);

        rerender(
            <ActionStripButton icon={<svg />} count={2}>
                Filter
            </ActionStripButton>,
        );
        expect(screen.getByRole("button")).toHaveTextContent("2");
    });

    it("shows a dot when something is waiting, and passes clicks through", () => {
        const onClick = vi.fn();
        render(
            <ActionStrip>
                <ActionStripButton
                    icon={<svg />}
                    dot
                    aria-label="Settle, money owed"
                    onClick={onClick}
                >
                    Settle
                </ActionStripButton>
                <ActionStripButton icon={<svg />}>Trends</ActionStripButton>
            </ActionStrip>,
        );

        expect(screen.getAllByTestId("action-dot")).toHaveLength(1);
        screen.getByRole("button", { name: "Settle, money owed" }).click();
        expect(onClick).toHaveBeenCalledTimes(1);
    });
});
