import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HomeNotification } from "../HomeNotification";
import {
    useNotifications,
    type NotificationsState,
} from "../../../hooks/useNotifications";
import { onAppEvent } from "../../../lib/appEvents";
import type { AppNotification } from "../../../lib/notifications";

vi.mock("../../../hooks/useNotifications", () => ({
    useNotifications: vi.fn(),
}));

const row = (
    id: string,
    extra: Partial<AppNotification> = {},
): AppNotification => ({
    id,
    type: "credit_card_due",
    group: "needs",
    title: `Card ${id}`,
    meta: "S$10.00 overdue",
    cta: "Pay",
    action: { kind: "pay", cardId: id, month: "2026-10" },
    canDismiss: true,
    ...extra,
});

const show = (state: Partial<NotificationsState>) =>
    vi.mocked(useNotifications).mockReturnValue({
        memberId: "mem-1",
        notifications: [],
        unreadIds: new Set(),
        isReady: true,
        error: null,
        retry: vi.fn(),
        dismiss: vi.fn(),
        markAllRead: vi.fn(),
        ...state,
    });

describe("HomeNotification", () => {
    beforeEach(() => vi.clearAllMocks());

    it("shows only the first, and opens the rest from the link", () => {
        show({ notifications: [row("a"), row("b"), row("c")] });
        const onOpen = vi.fn();
        const off = onAppEvent("notifications:open", onOpen);
        render(<HomeNotification />);

        expect(screen.getByText("Card a")).toBeInTheDocument();
        expect(screen.queryByText("Card b")).toBeNull();
        expect(screen.queryByRole("button", { name: /Dismiss/ })).toBeNull();
        fireEvent.click(
            screen.getByRole("button", { name: "2 more notifications" }),
        );
        expect(onOpen).toHaveBeenCalledTimes(1);
        off();
    });

    it("runs the action and moves on to the next once it's gone", async () => {
        show({ notifications: [row("a"), row("b")] });
        const onPay = vi.fn();
        const off = onAppEvent("card:pay", onPay);
        const { rerender } = render(<HomeNotification />);
        expect(
            screen.getByRole("button", { name: "1 more notification" }),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Pay: Card a" }));
        expect(onPay).toHaveBeenCalledWith({ cardId: "a", month: "2026-10" });

        show({ notifications: [row("b")] });
        rerender(<HomeNotification />);
        expect(await screen.findByText("Card b")).toBeInTheDocument();
        expect(screen.queryByText(/more notification/)).toBeNull();
        off();
    });

    it("closes the slot when nothing is left", async () => {
        show({ notifications: [row("a")] });
        const { rerender } = render(<HomeNotification />);
        show({});
        rerender(<HomeNotification />);
        await waitFor(() =>
            expect(screen.queryByTestId("home-notification")).toBeNull(),
        );
    });

    it("offers Retry when the list can't load, unless the page already does", () => {
        const retry = vi.fn();
        show({ error: new Error("Timeout"), retry });
        const { rerender } = render(<HomeNotification />);
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(retry).toHaveBeenCalledTimes(1);

        vi.mocked(useNotifications).mockClear();
        rerender(<HomeNotification hideError />);
        return waitFor(() =>
            expect(screen.queryByText("Notifications didn't load")).toBeNull(),
        );
    });
});
