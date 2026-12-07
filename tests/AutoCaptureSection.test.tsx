import {
    render,
    screen,
    fireEvent,
    waitFor,
    within,
} from "@testing-library/react";
import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../src/lib/queryClient";
import { AutoCaptureSection } from "../src/components/settings/AutoCaptureSection";
import { mockFinanceService } from "../src/services/mockFinanceService";
import { financeService } from "../src/services/financeService";
import { sha256Hex, CAPTURE_TOKEN_PATTERN } from "../src/lib/capture/token";

const MEMBER = "mem-00000000-0011";

function renderSection() {
    return render(
        <QueryClientProvider client={queryClient}>
            <AutoCaptureSection memberId={MEMBER} />
        </QueryClientProvider>,
    );
}

describe("AutoCaptureSection", () => {
    beforeEach(() => {
        localStorage.clear();
        mockFinanceService.resetData();
    });
    afterEach(() => vi.restoreAllMocks());

    it("creates a token, shows it once, stores only the hash, and hands off to the setup wizard", async () => {
        renderSection();
        const newButton = await screen.findByRole("button", {
            name: /New Token/i,
        });
        await waitFor(() => expect(newButton).toBeEnabled());
        fireEvent.click(newButton);
        const createBtn = await screen.findByRole("button", { name: "Create" });
        expect(createBtn).toBeDisabled();
        const deviceInput = screen.getByLabelText("Device name");
        expect(deviceInput).toHaveValue("");
        fireEvent.change(deviceInput, { target: { value: "My Phone" } });
        expect(createBtn).toBeEnabled();
        fireEvent.click(createBtn);

        const shown = await screen.findByTestId("new-capture-token");
        const token = shown.textContent ?? "";
        expect(token).toMatch(CAPTURE_TOKEN_PATTERN);
        expect(screen.getByText("Shown once")).toBeInTheDocument();
        expect(screen.getByText("Demo mode")).toBeInTheDocument();
        expect(
            screen.queryByText("Needs backend update."),
        ).not.toBeInTheDocument();

        const rows = mockFinanceService.inbox.getStoredTokenRows();
        expect(rows).toHaveLength(1);
        expect(rows[0].token_hash).toBe(await sha256Hex(token));
        expect(JSON.stringify(rows)).not.toContain(token);
        expect(
            localStorage.getItem("budget_bubby_mock_inbox_v1") ?? "",
        ).not.toContain(token);

        fireEvent.click(
            screen.getByRole("button", { name: "Open Setup Guide" }),
        );
        const wizard = await screen.findByTestId("capture-setup-wizard");
        await waitFor(() =>
            expect(
                screen.queryByTestId("new-capture-token"),
            ).not.toBeInTheDocument(),
        );
        expect(within(wizard).getByText("Step 2 of 4")).toBeInTheDocument();
        expect(
            within(wizard).getByText("Includes your token"),
        ).toBeInTheDocument();

        fireEvent.click(
            within(wizard).getByRole("button", { name: "Preview prompt" }),
        );
        const modalPrompt = within(wizard).getByTestId("ios-shortcut-prompt");
        expect(modalPrompt.textContent).toContain(`Bearer ${token}`);
        expect(modalPrompt.textContent).not.toContain("YOUR_TOKEN");

        fireEvent.click(within(wizard).getByRole("button", { name: "Back" }));
        expect(within(wizard).getByText("Step 1 of 4")).toBeInTheDocument();
        expect(
            within(wizard).getByTestId("wizard-capture-token"),
        ).toHaveTextContent(token);
        expect(within(wizard).getByText("Token ready")).toBeInTheDocument();

        fireEvent.click(
            within(wizard).getByRole("button", { name: "Close modal" }),
        );
        await waitFor(() =>
            expect(
                screen.queryByTestId("capture-setup-wizard"),
            ).not.toBeInTheDocument(),
        );

        const list = await screen.findByRole("list", {
            name: "Capture tokens",
        });
        expect(
            within(list).getByText(`•••• ${token.slice(-4)}`),
        ).toBeInTheDocument();
        expect(within(list).getByText("Never used")).toBeInTheDocument();
    });

    it("revokes through a confirmation", async () => {
        await mockFinanceService.createCaptureToken("Pixel", MEMBER);
        renderSection();
        fireEvent.click(
            await screen.findByRole("button", { name: "Revoke Pixel token" }),
        );
        expect(await screen.findByText("Revoke Token?")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
        await waitFor(() =>
            expect(
                screen.queryByRole("list", { name: "Capture tokens" }),
            ).not.toBeInTheDocument(),
        );
        expect(
            mockFinanceService.inbox.getStoredTokenRows()[0].revoked_at,
        ).toBeTruthy();
    });

    it("disables New Token at the 3-token limit", async () => {
        for (const label of ["a", "b", "c"]) {
            await mockFinanceService.createCaptureToken(label, MEMBER);
        }
        await expect(
            mockFinanceService.createCaptureToken("d", MEMBER),
        ).rejects.toThrow(/up to 3/);
        renderSection();
        await screen.findByRole("list", { name: "Capture tokens" });
        expect(
            screen.getByRole("button", { name: /New Token/i }),
        ).toBeDisabled();
    });

    it("shows the database alert before the migration", async () => {
        vi.spyOn(financeService, "listCaptureTokens").mockResolvedValue({
            available: false,
            tokens: [],
        });
        renderSection();
        expect(await screen.findByText("Not available")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: /New Token/i }),
        ).toBeDisabled();
    });

    it("guides Android users through single-macro MacroDroid steps in the wizard", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText },
        });
        vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(
            "Mozilla/5.0 (Linux; Android 14; Pixel 8)",
        );

        renderSection();
        fireEvent.click(
            await screen.findByTestId("open-capture-setup-wizard"),
        );

        const wizard = await screen.findByTestId("capture-setup-wizard");
        const androidTab = within(wizard).getByRole("tab", {
            name: "Android",
        });
        await waitFor(() =>
            expect(androidTab).toHaveAttribute("aria-selected", "true"),
        );
        expect(within(wizard).getByText("Step 1 of 5")).toBeInTheDocument();
        expect(within(wizard).getByLabelText("Device name")).toHaveValue("");

        fireEvent.click(within(wizard).getByRole("button", { name: "Next" }));
        expect(within(wizard).getByText("Step 2 of 5")).toBeInTheDocument();
        expect(
            within(wizard).getByText(/Google Wallet, Messages/i),
        ).toBeInTheDocument();

        fireEvent.click(within(wizard).getByRole("button", { name: "Next" }));
        expect(within(wizard).getByText("Step 3 of 5")).toBeInTheDocument();
        expect(
            within(wizard).getByText(/Enable regular expression matching/i),
        ).toBeInTheDocument();
        expect(
            within(wizard).getByTestId("android-amount-regex").textContent,
        ).toBeTruthy();

        fireEvent.click(within(wizard).getByRole("button", { name: "Next" }));
        expect(within(wizard).getByText("Step 4 of 5")).toBeInTheDocument();
        const macroCode = within(wizard).getByTestId("android-macro-json");
        expect(JSON.parse(macroCode.textContent ?? "")).toEqual({
            raw_text: "{notification}",
            title: "{not_title}",
            app: "{not_app_name}",
        });

        fireEvent.click(
            within(wizard).getByRole("button", {
                name: "Copy MacroDroid JSON",
            }),
        );
        await waitFor(() =>
            expect(writeText).toHaveBeenCalledWith(macroCode.textContent),
        );
    });

    it("guides iPhone users through Apple Intelligence and Manual setup in the wizard", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText },
        });
        vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(
            "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X)",
        );

        renderSection();
        fireEvent.click(
            await screen.findByTestId("open-capture-setup-wizard"),
        );

        const wizard = await screen.findByTestId("capture-setup-wizard");
        const tabs = within(wizard).getAllByRole("tab");
        expect(tabs).toHaveLength(2);
        const iphoneTab = within(wizard).getByRole("tab", { name: "iPhone" });
        await waitFor(() =>
            expect(iphoneTab).toHaveAttribute("aria-selected", "true"),
        );
        expect(within(wizard).getByText("Step 1 of 4")).toBeInTheDocument();

        const wizardDeviceInput = await within(wizard).findByLabelText(
            "Device name",
        );
        expect(wizardDeviceInput).toHaveValue("");
        const wizardCreateBtn = within(wizard).getByRole("button", {
            name: "Create Token",
        });
        expect(wizardCreateBtn).toBeDisabled();

        fireEvent.change(wizardDeviceInput, {
            target: { value: "Work Phone" },
        });
        expect(wizardCreateBtn).toBeEnabled();
        fireEvent.click(wizardCreateBtn);

        const createdCode = await within(wizard).findByTestId(
            "wizard-capture-token",
        );
        const createdToken = createdCode.textContent ?? "";
        expect(createdToken).toMatch(CAPTURE_TOKEN_PATTERN);
        expect(within(wizard).getByText("Token ready")).toBeInTheDocument();

        fireEvent.click(within(wizard).getByRole("button", { name: "Next" }));
        expect(within(wizard).getByText("Step 2 of 4")).toBeInTheDocument();
        expect(
            within(wizard).getByText("Includes your token"),
        ).toBeInTheDocument();

        fireEvent.click(
            within(wizard).getByRole("button", {
                name: "Copy Describe a shortcut prompt",
            }),
        );
        await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
        const copiedPrompt = writeText.mock.calls[0][0] as string;
        expect(copiedPrompt).toContain(`Bearer ${createdToken}`);
        expect(copiedPrompt).toContain("POST");
        expect(copiedPrompt).toContain("Authorization");
        expect(copiedPrompt).toContain("Wallet");
        expect(copiedPrompt).toContain("Notification");
        expect(copiedPrompt).toContain("raw_text");
        expect(copiedPrompt).toContain("amount");
        expect(copiedPrompt).toContain("merchant");
        expect(copiedPrompt).toContain("card");
        expect(copiedPrompt).toContain("/functions/v1/capture-expense");

        fireEvent.click(within(wizard).getByRole("button", { name: "Next" }));
        expect(within(wizard).getByText("Step 3 of 4")).toBeInTheDocument();
        expect(
            within(wizard).getByText(/Describe a change/i),
        ).toBeInTheDocument();

        fireEvent.click(
            within(wizard).getByRole("button", {
                name: "No Apple Intelligence? Switch to manual steps",
            }),
        );
        expect(within(wizard).getByText("Step 2 of 5")).toBeInTheDocument();
        expect(
            within(wizard).getByText(/Wallet \(Any Card\)/i),
        ).toBeInTheDocument();
        expect(
            within(wizard).getByText(/Notification \(your bank apps\)/i),
        ).toBeInTheDocument();

        fireEvent.click(within(wizard).getByRole("button", { name: "Next" }));
        expect(within(wizard).getByText("Step 3 of 5")).toBeInTheDocument();
        expect(
            within(wizard).getByText(/Get Contents of URL/i),
        ).toBeInTheDocument();
        expect(within(wizard).getByText("POST")).toBeInTheDocument();
        expect(
            within(wizard).getByText(/amount = Wallet Amount/i),
        ).toBeInTheDocument();

        fireEvent.click(within(wizard).getByRole("button", { name: "Next" }));
        expect(within(wizard).getByText("Step 4 of 5")).toBeInTheDocument();
        expect(within(wizard).getByText("raw_text")).toBeInTheDocument();
        expect(
            within(wizard).getByText("Notification Body"),
        ).toBeInTheDocument();
        expect(
            within(wizard).queryByText(/ISO 8601|Formatted Date/i),
        ).not.toBeInTheDocument();

        fireEvent.click(
            within(wizard).getByRole("button", {
                name: "Have Apple Intelligence? Use AI prompt",
            }),
        );
        expect(within(wizard).getByText("Step 2 of 4")).toBeInTheDocument();
    });
});
