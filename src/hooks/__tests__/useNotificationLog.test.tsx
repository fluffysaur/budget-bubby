import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useNotificationLog } from "../useNotificationLog";
import { financeService } from "../../services/financeService";
import { onAppEvent } from "../../lib/appEvents";

const MEMBER = "mem-1";
const REF = { key: "bill-a", type: "credit_card_due" };

async function setup() {
    vi.spyOn(financeService, "getNotificationLog").mockResolvedValue([]);
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    const { result } = renderHook(() => useNotificationLog(MEMBER), {
        wrapper: ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={client}>
                {children}
            </QueryClientProvider>
        ),
    });
    await waitFor(() => expect(result.current.query.data).toEqual([]));
    return result;
}

describe("useNotificationLog", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("dismisses at once, before the save finishes", async () => {
        let finish = () => {};
        const save = vi
            .spyOn(financeService, "dismissNotification")
            .mockReturnValue(new Promise<void>((r) => (finish = r)));
        const result = await setup();

        act(() => void result.current.dismiss(REF));
        await waitFor(() =>
            expect(result.current.query.data?.[0]).toMatchObject({
                reminder_key: "bill-a",
                dismissed_at: expect.any(String),
            }),
        );
        expect(save).toHaveBeenCalledWith(MEMBER, REF);
        await act(async () => finish());
        expect(result.current.query.data?.[0].dismissed_at).toBeTruthy();
    });

    it("brings it back and says so when the save fails", async () => {
        vi.spyOn(financeService, "dismissNotification").mockRejectedValue(
            new Error("Offline"),
        );
        const onError = vi.fn();
        const off = onAppEvent("app:error", onError);
        const result = await setup();

        await act(() => result.current.dismiss(REF));
        await waitFor(() =>
            expect(result.current.query.data?.[0]?.dismissed_at).toBeNull(),
        );
        expect(onError).toHaveBeenCalledWith({
            title: "Dismiss failed",
            subtitle: "Offline",
        });
        off();
    });

    it("saves nothing when there is nothing new to mark read", async () => {
        const save = vi.spyOn(financeService, "markNotificationsRead");
        const result = await setup();
        await act(() => result.current.markRead([]));
        expect(save).not.toHaveBeenCalled();
    });
});
