import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ColoursSheet } from "../src/components/bubby/ColoursSheet";
import { HouseholdProvider } from "../src/context/HouseholdContext";
import { initAccent } from "../src/lib/accent";
import { onAppEvent } from "../src/lib/appEvents";
import { SCARF_COLOURS } from "../src/lib/personalColours";
import { queryClient } from "../src/lib/queryClient";
import { keys } from "../src/lib/queryKeys";
import { financeService } from "../src/services/financeService";
import type { HouseholdMember, HouseholdOverview } from "../src/types/finance";

vi.mock("../src/context/AuthContext", () => ({
    useAuth: () => ({ memberIdentity: { userId: "u-alex" } }),
}));

const ALEX: HouseholdMember = {
    id: "m-alex",
    household_id: "hh",
    user_id: "u-alex",
    display_name: "Alex",
    role: "owner",
};
const SAM: HouseholdMember = {
    ...ALEX,
    id: "m-sam",
    user_id: "u-sam",
    display_name: "Sam",
};

/** Stands in for the saved row, so refetches return what was stored. */
let stored: HouseholdMember[];

function seed(members: HouseholdMember[]) {
    stored = members;
    vi.spyOn(financeService, "getHouseholdOverview").mockImplementation(
        async () => ({ members: stored }) as HouseholdOverview,
    );
    queryClient.setQueryData(keys.overview.all, { members });
}

function mockSave() {
    return vi
        .spyOn(financeService, "setMemberProfileColour")
        .mockImplementation(async (id, colour) => {
            stored = stored.map((m) =>
                m.id === id ? { ...m, profile_colour: colour } : m,
            );
        });
}

function sheet(isOpen = true, onClose = vi.fn()) {
    return (
        <HouseholdProvider>
            <ColoursSheet isOpen={isOpen} onClose={onClose} />
        </HouseholdProvider>
    );
}

const myBubby = () =>
    within(screen.getByRole("radiogroup", { name: "My Bubby" }));
const appTheme = () =>
    within(screen.getByRole("radiogroup", { name: "App Theme" }));
const scarves = () =>
    [...document.querySelectorAll("[data-scarf]")].map((el) =>
        el.getAttribute("data-scarf"),
    );

describe("ColoursSheet", () => {
    beforeEach(() => {
        localStorage.clear();
        initAccent();
        queryClient.clear();
    });
    afterEach(() => {
        vi.restoreAllMocks();
        queryClient.clear();
    });

    it("starts a couple on their default colours and marks the partner's", () => {
        seed([ALEX, SAM]);
        render(sheet());
        expect(myBubby().getByRole("radio", { name: "Lilac" })).toBeChecked();
        expect(
            myBubby().getByRole("radio", { name: "Honey, Sam has this" }),
        ).toBeEnabled();
        expect(screen.getByText("You both see this")).toBeInTheDocument();
    });

    it("saves only my own colour, and the scarf changes at once", async () => {
        seed([ALEX, SAM]);
        const save = mockSave();
        render(sheet());
        fireEvent.click(myBubby().getByRole("radio", { name: "Ocean" }));
        await waitFor(() =>
            expect(save).toHaveBeenCalledWith("m-alex", "ocean"),
        );
        await waitFor(() =>
            expect(scarves()).toEqual([
                SCARF_COLOURS.ocean,
                SCARF_COLOURS.honey,
            ]),
        );
    });

    it("lets me pick my partner's colour, or no scarf", async () => {
        seed([ALEX, SAM]);
        const save = mockSave();
        render(sheet());
        fireEvent.click(
            myBubby().getByRole("radio", { name: "Honey, Sam has this" }),
        );
        await waitFor(() =>
            expect(scarves()).toEqual([
                SCARF_COLOURS.honey,
                SCARF_COLOURS.honey,
            ]),
        );
        fireEvent.click(myBubby().getByRole("radio", { name: "None" }));
        await waitFor(() => expect(scarves()).toEqual([SCARF_COLOURS.honey]));
        await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    });

    it("keeps the last of several quick taps", async () => {
        seed([ALEX, SAM]);
        const save = mockSave();
        render(sheet());
        for (const name of ["Ocean", "Pine", "Slate"])
            fireEvent.click(myBubby().getByRole("radio", { name }));
        await waitFor(() => expect(save).toHaveBeenCalledTimes(3));
        await waitFor(() => expect(queryClient.isFetching()).toBe(0));
        expect(stored[0].profile_colour).toBe("slate");
        expect(myBubby().getByRole("radio", { name: "Slate" })).toBeChecked();
    });

    it("puts the old scarf back when the save fails, and retries", async () => {
        seed([ALEX, SAM]);
        const save = vi
            .spyOn(financeService, "setMemberProfileColour")
            .mockRejectedValueOnce(new Error("no such column"));
        render(sheet());
        fireEvent.click(myBubby().getByRole("radio", { name: "Pine" }));
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Couldn't save your colour",
        );
        expect(myBubby().getByRole("radio", { name: "Lilac" })).toBeChecked();

        mockSave();
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        await waitFor(() =>
            expect(
                myBubby().getByRole("radio", { name: "Pine" }),
            ).toBeChecked(),
        );
        expect(save).toHaveBeenLastCalledWith("m-alex", "pine");
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("tells me about a failed save after the sheet has closed", async () => {
        seed([ALEX, SAM]);
        let fail = (_: Error) => {};
        vi.spyOn(financeService, "setMemberProfileColour").mockReturnValue(
            new Promise((_, reject) => {
                fail = reject;
            }),
        );
        const onError = vi.fn();
        const off = onAppEvent("app:error", onError);
        const { rerender } = render(sheet());
        fireEvent.click(myBubby().getByRole("radio", { name: "Pine" }));
        await waitFor(() =>
            expect(financeService.setMemberProfileColour).toHaveBeenCalled(),
        );
        rerender(sheet(false));
        await act(async () => fail(new Error("offline")));
        await waitFor(() =>
            expect(onError).toHaveBeenCalledWith({
                title: "Couldn't save your colour",
            }),
        );
        off();
    });

    it("starts someone on their own on None, without the couple's caption", () => {
        seed([ALEX]);
        render(sheet());
        expect(myBubby().getByRole("radio", { name: "None" })).toBeChecked();
        expect(scarves()).toEqual([]);
        expect(screen.queryByText("You both see this")).not.toBeInTheDocument();
    });

    it("applies the App Theme to this phone without saving anything", () => {
        seed([ALEX, SAM]);
        const save = mockSave();
        render(sheet());
        expect(appTheme().getByRole("radio", { name: "Peony" })).toBeChecked();
        fireEvent.click(appTheme().getByRole("radio", { name: "Honey" }));
        expect(document.documentElement).toHaveAttribute(
            "data-accent",
            "honey",
        );
        expect(appTheme().getByRole("radio", { name: "Honey" })).toBeChecked();
        expect(save).not.toHaveBeenCalled();
    });

    it("closes from Done", () => {
        seed([ALEX, SAM]);
        const onClose = vi.fn();
        render(sheet(true, onClose));
        fireEvent.click(screen.getByRole("button", { name: "Done" }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
