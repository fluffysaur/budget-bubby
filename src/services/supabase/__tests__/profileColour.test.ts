import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseFinanceServiceImpl } from "../../supabaseFinanceService";
import { mockFinanceService } from "../../mockFinanceService";

function serviceReturning(error: { code: string; message: string } | null) {
    const single = vi.fn(async () => ({ data: null, error }));
    const eq = vi.fn(() => ({ select: () => ({ single }) }));
    const update = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ update }));
    const client = { from } as unknown as SupabaseClient;
    const service = new SupabaseFinanceServiceImpl(client);
    return { service, from, update, eq };
}

describe("setMemberProfileColour", () => {
    afterEach(() => mockFinanceService.resetData());

    it("updates only that member's row", async () => {
        const { service, from, update, eq } = serviceReturning(null);
        await service.setMemberProfileColour("m-1", "ocean");
        expect(from).toHaveBeenCalledWith("household_members");
        expect(update).toHaveBeenCalledWith({ profile_colour: "ocean" });
        expect(eq).toHaveBeenCalledWith("id", "m-1");
    });

    it("rejects before the column exists, so the pick can be undone", async () => {
        const { service } = serviceReturning({
            code: "PGRST204",
            message: "Could not find the 'profile_colour' column",
        });
        await expect(
            service.setMemberProfileColour("m-1", "none"),
        ).rejects.toMatchObject({ code: "PGRST204" });
    });

    it("is kept in the demo household", async () => {
        const { members } = await mockFinanceService.getHouseholdOverview();
        await mockFinanceService.setMemberProfileColour(members[0].id, "none");
        const after = await mockFinanceService.getHouseholdOverview();
        expect(after.members[0].profile_colour).toBe("none");
        expect(after.members[1].profile_colour).toBe(members[1].profile_colour);
    });
});
