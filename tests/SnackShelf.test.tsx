import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { SnackShelf } from "../src/components/bubby/SnackShelf";
import { snackDetails } from "../src/lib/bubby/snacks";
import { onAppEvent } from "../src/lib/appEvents";

let reduceMotion = true;

vi.mock("motion/react", async (importOriginal) => {
    const actual = await importOriginal<typeof import("motion/react")>();
    return { ...actual, useReducedMotion: () => reduceMotion };
});

describe("snackDetails", () => {
    it("shows the exact date and the quests for new snacks", () => {
        expect(
            snackDetails({
                id: "cake",
                week: "2026-11-02",
                earnedAt: "2026-11-04",
                quests: ["balances", "recap"],
            }),
        ).toEqual({
            label: "Cake Slice",
            when: "Earned 4 Nov 2026",
            reasons: ["Updated balances", "Read the weekly recap"],
        });
    });

    it("falls back to the week and a summary for older snacks", () => {
        expect(snackDetails({ id: "fish", week: "2026-11-02" })).toEqual({
            label: "Fish",
            when: "Week of 2 Nov 2026",
            reasons: ["Weekly quests done"],
        });
    });

    it("describes the welcome snack", () => {
        expect(snackDetails({ id: "fish", week: "onboarding" })).toEqual({
            label: "Fish",
            when: "Welcome gift",
            reasons: ["Hatched Bubby"],
        });
    });
});

describe("SnackShelf", () => {
    const snack = {
        id: "dumpling",
        week: "2026-11-09",
        earnedAt: "2026-11-11",
        quests: ["balances"],
    };
    let reactions: { kind: string; memberId?: string }[];
    let off: () => void;

    beforeEach(() => {
        reduceMotion = true;
        reactions = [];
        off = onAppEvent("bubby:react", (d) => reactions.push(d));
    });

    afterEach(() => off());

    it("opens the details on tap and keeps the collection item named for e2e", () => {
        render(<SnackShelf snacks={[snack]} meId="m1" canFeed />);

        expect(
            screen.getByRole("listitem", { name: "Dumpling" }),
        ).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole("button", { name: "Dumpling, details" }),
        );

        expect(screen.getByText("Earned 11 Nov 2026")).toBeInTheDocument();
        expect(screen.getByText("Updated balances")).toBeInTheDocument();
        expect(
            screen.getByText("Won't fill the belly."),
        ).toBeInTheDocument();
    });

    it("feeds your own penguin a munch and keeps the snack", () => {
        render(<SnackShelf snacks={[snack]} meId="m1" canFeed />);
        fireEvent.click(
            screen.getByRole("button", { name: "Dumpling, details" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Treat Bubby" }));

        expect(reactions).toEqual([{ kind: "munch", memberId: "m1" }]);
        expect(
            screen.getByRole("listitem", { name: "Dumpling" }),
        ).toBeInTheDocument();
    });

    it("scrolls to the penguin and hops the snack when motion is allowed", () => {
        reduceMotion = false;
        const scroll = vi.fn();
        Element.prototype.scrollIntoView = scroll;
        render(
            <>
                <button type="button" data-snack-target="">
                    penguin
                </button>
                <SnackShelf snacks={[snack]} meId="m1" canFeed />
            </>,
        );
        fireEvent.click(
            screen.getByRole("button", { name: "Dumpling, details" }),
        );
        fireEvent.click(screen.getByRole("button", { name: "Treat Bubby" }));

        expect(screen.getByTestId("snack-hop")).toBeInTheDocument();
        expect(reactions).toEqual([]);
        expect(scroll).toHaveBeenCalledWith({
            behavior: "smooth",
            block: "center",
        });
    });

    it("disables feeding while your Bubby is still an egg", () => {
        render(<SnackShelf snacks={[snack]} meId="m1" canFeed={false} />);
        fireEvent.click(
            screen.getByRole("button", { name: "Dumpling, details" }),
        );

        expect(
            screen.getByRole("button", { name: "Treat Bubby" }),
        ).toBeDisabled();
        expect(screen.getByText("Hatch your Bubby first.")).toBeInTheDocument();
    });
});
