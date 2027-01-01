import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { NotificationHost } from "../NotificationHost";
import { HouseholdProvider } from "../../../context/HouseholdContext";
import { emitAppEvent } from "../../../lib/appEvents";
import { financeService } from "../../../services/financeService";

// The real recap card pulls in Bubby; a stub keeps these tests about the sheet
vi.mock("../../dashboard/WeeklyRecapCard", () => ({
    default: ({ onAcknowledged }: { onAcknowledged?: () => void }) => (
        <button type="button" onClick={onAcknowledged}>
            Nice!
        </button>
    ),
}));

const at = (iso: string) => vi.setSystemTime(new Date(iso));

function renderHost(onOpenPath = vi.fn()) {
    render(
        <HouseholdProvider>
            <NotificationHost onOpenPath={onOpenPath} />
        </HouseholdProvider>,
    );
    return onOpenPath;
}

describe("NotificationHost", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.useFakeTimers({ toFake: ["Date"] });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("opens the weekly recap and dismisses it once acknowledged", async () => {
        at("2026-11-11T04:00:00Z"); // Wednesday
        const dismiss = vi.spyOn(financeService, "dismissNotification");
        renderHost();
        act(() => emitAppEvent("recap:open", {}));
        fireEvent.click(await screen.findByRole("button", { name: "Nice!" }));
        await waitFor(() =>
            expect(dismiss).toHaveBeenCalledWith(
                expect.any(String),
                expect.objectContaining({
                    key: expect.stringMatching(/^recap-.*-2026-11-02$/),
                }),
            ),
        );
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("has no recap to open later in the week", () => {
        at("2026-11-12T04:00:00Z"); // Thursday
        renderHost();
        act(() => emitAppEvent("recap:open", {}));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("goes to the cards page when the bill can't be found", () => {
        at("2026-11-12T04:00:00Z");
        const onOpenPath = renderHost();
        act(() =>
            emitAppEvent("card:pay", { cardId: "gone", month: "2026-10" }),
        );
        expect(onOpenPath).toHaveBeenCalledWith("/accounts/cards");
    });
});
