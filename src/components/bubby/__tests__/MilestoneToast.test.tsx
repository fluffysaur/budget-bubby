import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LazyMotion, domAnimation } from "motion/react";
import { MilestoneToast } from "../MilestoneToast";

describe("MilestoneToast info variant", () => {
    it("shows a polite notice with an OK button and no primary action", () => {
        const onAcknowledge = vi.fn();
        render(
            <LazyMotion features={domAnimation} strict>
                <MilestoneToast
                    variant="info"
                    title="Moved to budget"
                    subtitle="Hotel deposit"
                    primaryLabel="Meet Bubby"
                    onPrimary={vi.fn()}
                    onAcknowledge={onAcknowledge}
                    onTimeout={vi.fn()}
                />
            </LazyMotion>,
        );

        const toast = screen.getByTestId("notice-toast");
        expect(toast).toHaveAttribute("role", "status");
        expect(toast).toHaveTextContent("Moved to budget");
        expect(
            screen.queryByRole("button", { name: "Meet Bubby" }),
        ).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "OK" }));
        expect(onAcknowledge).toHaveBeenCalled();
    });
});
