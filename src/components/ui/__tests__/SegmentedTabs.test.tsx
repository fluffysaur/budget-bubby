import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SegmentedTabs } from "../SegmentedTabs";

describe("SegmentedTabs", () => {
    it("scrolls horizontally only and lets vertical swipes pass through", () => {
        render(
            <SegmentedTabs
                tabs={[
                    { id: "a", label: "A" },
                    { id: "b", label: "B" },
                ]}
                activeTab="a"
                onChange={vi.fn()}
            />,
        );
        const nav = screen.getByRole("navigation");
        expect(nav.className).toContain("overflow-x-auto");
        expect(nav.className).toContain("overflow-y-hidden");
        expect(nav.className).toContain("touch-pan-x");
    });

    it.each([
        ["lilac", "text-(--text-on-pastel)"],
        ["butter", "text-(--text-on-pastel)"],
        ["mint", "text-(--text-on-pastel)"],
        ["white", "text-(--text-ink)"],
    ] as const)("colours the selected %s tab's label", (accent, textClass) => {
        render(
            <SegmentedTabs
                tabs={[{ id: "a", label: "A" }]}
                activeTab="a"
                accent={accent}
                onChange={vi.fn()}
            />,
        );
        const { className } = screen.getByRole("tab", { selected: true });
        const colours = className
            .split(" ")
            .filter((c) => /^text-\(--/.test(c));
        expect(colours).toEqual([textClass]);
    });
});
