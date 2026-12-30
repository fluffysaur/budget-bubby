import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SetAsideTile } from "../SetAsideTile";
import type { SetAsideItem } from "../../../lib/setAside";

vi.mock("../../../context/PrivacyContext", () => ({
    usePrivacy: () => ({ isPrivacyMode: false }),
}));

const item = {
    categoryId: "c1",
    name: "Savings",
    icon: "",
    target: 500,
    saved: 500,
    isDone: true,
} as SetAsideItem;

describe("SetAsideTile", () => {
    it.each([true, false])("sits on the same white slab (done: %s)", (done) => {
        render(
            <SetAsideTile item={{ ...item, isDone: done }} onClick={vi.fn()} />,
        );
        expect(screen.getByRole("button")).toHaveClass(
            "bg-(--bg-card)",
            "border-(--border-slab)",
            "shadow-slab",
            "hover:bg-(--bg-cream)",
        );
    });
});
