import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PinLoginScreen } from "../PinLoginScreen";
import * as biometrics from "../../../lib/webauthnBiometrics";

const signInWithPin = vi.fn();

vi.mock("../../../context/AuthContext", () => ({
    useAuth: () => ({
        signInWithPin,
        authLoading: false,
        authError: null,
        clearAuthError: vi.fn(),
    }),
}));

vi.mock("../../../services/supabaseClient", () => ({
    isSupabaseConfigured: () => false,
}));

vi.mock("../../../services/financeService", () => ({
    isDemoModeActive: () => false,
}));

describe("PinLoginScreen biometric enrollment error handling", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        signInWithPin.mockReset().mockResolvedValue(true);
        vi.spyOn(biometrics, "isBiometricsAvailable").mockResolvedValue(true);
        vi.spyOn(biometrics, "isBiometricsEnrolled").mockReturnValue(false);
    });

    it("surfaces enrollment errors in the prompt modal without closing or calling onSuccess, and allows retry or skip", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const enrollSpy = vi
            .spyOn(biometrics, "enrollBiometrics")
            .mockRejectedValueOnce(new Error("Passkey creation cancelled"));
        const onSuccess = vi.fn();

        render(<PinLoginScreen onSuccess={onSuccess} />);

        // Wait for biometric availability check to settle
        await waitFor(() => {
            expect(biometrics.isBiometricsAvailable).toHaveBeenCalled();
        });

        // Enter Demo PIN (000000) to trigger sign-in & enrollment prompt
        fireEvent.click(screen.getByText("Demo PIN: 000000"));

        await waitFor(() => {
            expect(
                screen.getByText("Enable Biometric Login?"),
            ).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId("confirm-enroll-biometrics-btn"));

        await waitFor(() => {
            expect(enrollSpy).toHaveBeenCalledWith(
                "000000",
                "Budget Bubbies Member",
            );
        });

        // Error is surfaced inside the modal, modal stays open, onSuccess is not called yet
        await waitFor(() => {
            expect(screen.getByRole("alert")).toHaveTextContent(
                "Passkey creation cancelled",
            );
        });
        expect(
            screen.getByText("Enable Biometric Login?"),
        ).toBeInTheDocument();
        expect(onSuccess).not.toHaveBeenCalled();

        // User can still skip after an error to proceed
        fireEvent.click(screen.getByTestId("skip-enroll-biometrics-btn"));

        expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    it("clears previous enrollment error when retrying successfully", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const enrollSpy = vi
            .spyOn(biometrics, "enrollBiometrics")
            .mockRejectedValueOnce(new Error("Device busy"))
            .mockResolvedValueOnce(true);
        const onSuccess = vi.fn();

        render(<PinLoginScreen onSuccess={onSuccess} />);

        await waitFor(() => {
            expect(biometrics.isBiometricsAvailable).toHaveBeenCalled();
        });

        fireEvent.click(screen.getByText("Demo PIN: 000000"));

        await waitFor(() => {
            expect(
                screen.getByText("Enable Biometric Login?"),
            ).toBeInTheDocument();
        });

        fireEvent.click(screen.getByTestId("confirm-enroll-biometrics-btn"));

        await waitFor(() => {
            expect(screen.getByRole("alert")).toHaveTextContent("Device busy");
        });

        fireEvent.click(screen.getByTestId("confirm-enroll-biometrics-btn"));

        await waitFor(() => {
            expect(enrollSpy).toHaveBeenCalledTimes(2);
            expect(onSuccess).toHaveBeenCalledTimes(1);
        });
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
});
