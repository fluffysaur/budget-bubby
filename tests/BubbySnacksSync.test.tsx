import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { mergeSnacks, useBubbySnacks } from "../src/hooks/useBubbySnacks";
import { financeService } from "../src/services/financeService";
import type { BubbySnack } from "../src/types/finance";

function wrapper() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
}

const fish: BubbySnack = { id: "fish", week: "onboarding" };
const cake: BubbySnack = {
    id: "cake",
    week: "2026-11-02",
    earnedAt: "2026-11-04",
    quests: ["balances"],
    earnedBy: "m2",
};

describe("mergeSnacks", () => {
    it("unions by week and prefers the household copy", () => {
        const localCake = { id: "cake", week: "2026-11-02" };
        expect(mergeSnacks([cake], [fish, localCake])).toEqual([cake, fish]);
    });
});

describe("useBubbySnacks", () => {
    afterEach(() => vi.restoreAllMocks());

    it("uploads local snacks the household copy lacks and shows both", async () => {
        const saved: BubbySnack[] = [cake];
        vi.spyOn(financeService, "getBubbySnacks").mockImplementation(
            async () => ({ available: true, snacks: [...saved] }),
        );
        const add = vi
            .spyOn(financeService, "addBubbySnacks")
            .mockImplementation(async (snacks) => {
                saved.push(...snacks);
                return true;
            });
        const local = [fish];

        const { result } = renderHook(() => useBubbySnacks(local), {
            wrapper: wrapper(),
        });

        await waitFor(() => expect(add).toHaveBeenCalledWith([fish]));
        await waitFor(() =>
            expect(result.current.map((s) => s.week)).toEqual([
                "2026-11-02",
                "onboarding",
            ]),
        );
        expect(add).toHaveBeenCalledTimes(1);
    });

    it("keeps the local collection while the table is missing", async () => {
        vi.spyOn(financeService, "getBubbySnacks").mockResolvedValue({
            available: false,
            snacks: [],
        });
        const add = vi.spyOn(financeService, "addBubbySnacks");
        const local = [fish];

        const { result } = renderHook(() => useBubbySnacks(local), {
            wrapper: wrapper(),
        });

        await waitFor(() =>
            expect(financeService.getBubbySnacks).toHaveBeenCalled(),
        );
        expect(result.current).toEqual([fish]);
        expect(add).not.toHaveBeenCalled();
    });
});
