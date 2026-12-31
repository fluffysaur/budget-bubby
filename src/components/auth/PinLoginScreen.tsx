/**
 * Minimalist 6-digit PIN Lock Screen with WebAuthn Biometric Authentication.
 * Unlocks Budget Bubby directly based on the user's unique 6-digit PIN or Touch ID / Face ID.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
    Delete,
    RotateCcw,
    Loader2,
    Fingerprint,
    CheckCircle2,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { BubbyIcon } from "../ui/BubbyIcon";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { applyThemeClass, readStoredTheme } from "../../lib/theme";
import { isSupabaseConfigured } from "../../services/supabaseClient";
import { isDemoModeActive } from "../../services/financeService";
import {
    isBiometricsAvailable,
    isBiometricsEnrolled,
    authenticateWithBiometrics,
    enrollBiometrics,
    disableBiometrics,
} from "../../lib/webauthnBiometrics";

export interface PinLoginScreenProps {
    onSuccess?: () => void;
}

export function PinLoginScreen({ onSuccess }: PinLoginScreenProps) {
    const { signInWithPin, authLoading, authError, clearAuthError } = useAuth();
    const isMockMode = !isSupabaseConfigured() || isDemoModeActive();
    const [pin, setPin] = useState<string>("");
    const [isShaking, setIsShaking] = useState<boolean>(false);
    const containerRef = useRef<HTMLDivElement>(null);

    // Biometrics States
    const [biometricsAvailable, setBiometricsAvailable] =
        useState<boolean>(false);
    const [biometricsEnrolled, setBiometricsEnrolled] =
        useState<boolean>(false);
    const [isBiometricAuthenticating, setIsBiometricAuthenticating] =
        useState<boolean>(false);
    const [biometricError, setBiometricError] = useState<string | null>(null);

    // Enrollment Prompt Modal State
    const [showEnrollPrompt, setShowEnrollPrompt] = useState<boolean>(false);
    const [pendingPin, setPendingPin] = useState<string>("");
    const [isEnrolling, setIsEnrolling] = useState<boolean>(false);
    const [enrollError, setEnrollError] = useState<string | null>(null);

    // Shown outside HouseholdProvider, so apply the saved theme here.
    useEffect(() => {
        applyThemeClass(readStoredTheme());
    }, []);

    // Check biometric support & status on mount
    useEffect(() => {
        let mounted = true;
        async function checkBio() {
            const available = await isBiometricsAvailable();
            const enrolled = isBiometricsEnrolled();
            if (mounted) {
                setBiometricsAvailable(available);
                setBiometricsEnrolled(enrolled);
            }
        }
        checkBio();
        return () => {
            mounted = false;
        };
    }, []);

    // Handle Biometric Unlock
    const handleBiometricUnlock = useCallback(async () => {
        if (authLoading || isBiometricAuthenticating) return;
        clearAuthError();
        setBiometricError(null);
        setIsBiometricAuthenticating(true);

        try {
            const unlockedPin = await authenticateWithBiometrics();
            if (unlockedPin) {
                const ok = await signInWithPin(unlockedPin);
                if (ok) {
                    onSuccess?.();
                    return;
                }
            }
            setBiometricError("Biometrics failed. Use PIN.");
        } catch (err: unknown) {
            const message =
                err instanceof Error ? err.message : "Biometrics cancelled.";
            setBiometricError(message);
        } finally {
            setIsBiometricAuthenticating(false);
        }
    }, [
        authLoading,
        isBiometricAuthenticating,
        clearAuthError,
        signInWithPin,
        onSuccess,
    ]);

    // Handle PIN submission
    const processPinSubmission = useCallback(
        async (submittedPin: string) => {
            const ok = await signInWithPin(submittedPin);
            if (ok) {
                // If biometrics are available but not yet enrolled, prompt enrollment
                if (biometricsAvailable && !isBiometricsEnrolled()) {
                    setEnrollError(null);
                    setPendingPin(submittedPin);
                    setShowEnrollPrompt(true);
                } else {
                    onSuccess?.();
                }
            } else {
                setIsShaking(true);
                setTimeout(() => {
                    setIsShaking(false);
                    setPin("");
                }, 600);
            }
        },
        [signInWithPin, biometricsAvailable, onSuccess],
    );

    // Clear any existing auth error when user starts typing
    const handleDigit = useCallback(
        async (digit: string) => {
            if (authLoading || pin.length >= 6) return;
            clearAuthError();
            setBiometricError(null);
            const nextPin = pin + digit;
            setPin(nextPin);

            // Once 6 digits are reached, immediately submit
            if (nextPin.length === 6) {
                await processPinSubmission(nextPin);
            }
        },
        [authLoading, pin, clearAuthError, processPinSubmission],
    );

    const handleBackspace = useCallback(() => {
        if (authLoading || pin.length === 0) return;
        clearAuthError();
        setBiometricError(null);
        setPin((prev) => prev.slice(0, -1));
    }, [authLoading, pin, clearAuthError]);

    const handleClear = useCallback(() => {
        if (authLoading) return;
        clearAuthError();
        setBiometricError(null);
        setPin("");
    }, [authLoading, clearAuthError]);

    // Disable Biometrics Handler
    const handleDisableBiometrics = useCallback(() => {
        disableBiometrics();
        setBiometricsEnrolled(false);
        setBiometricError(null);
    }, []);

    // Confirm Enrollment Handler
    const handleConfirmEnrollment = useCallback(async () => {
        if (!pendingPin) return;
        setIsEnrolling(true);
        setBiometricError(null);
        setEnrollError(null);
        try {
            await enrollBiometrics(pendingPin, "Budget Bubbies Member");
            setBiometricsEnrolled(true);
            setShowEnrollPrompt(false);
            onSuccess?.();
        } catch (err: unknown) {
            console.error("Failed to enroll biometrics:", err);
            const message =
                err instanceof Error && err.message
                    ? err.message
                    : "Failed to enroll biometrics. Try again or skip for now.";
            setEnrollError(message);
        } finally {
            setIsEnrolling(false);
        }
    }, [pendingPin, onSuccess]);

    const handleSkipEnrollment = useCallback(() => {
        setEnrollError(null);
        setShowEnrollPrompt(false);
        onSuccess?.();
    }, [onSuccess]);

    // Physical keyboard support
    useEffect(() => {
        function handleKeyDown(e: KeyboardEvent) {
            if (authLoading || showEnrollPrompt) return;
            if (e.key >= "0" && e.key <= "9") {
                e.preventDefault();
                handleDigit(e.key);
            } else if (e.key === "Backspace") {
                e.preventDefault();
                handleBackspace();
            } else if (e.key === "Escape") {
                e.preventDefault();
                handleClear();
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [
        authLoading,
        showEnrollPrompt,
        handleDigit,
        handleBackspace,
        handleClear,
    ]);

    // Focus container on mount
    useEffect(() => {
        containerRef.current?.focus();
    }, []);

    const numpadDigits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

    return (
        <div
            ref={containerRef}
            tabIndex={0}
            className="h-full w-full overflow-y-auto flex flex-col items-center bg-(--bg-canvas) text-(--text-ink) px-4 py-8 select-none outline-none"
        >
            <div className="my-auto w-full max-w-xs flex flex-col items-center">
                {/* App Branding & Icon */}
                <div className="flex h-16 w-16 items-end justify-center rounded-3xl bg-(--pastel-lilac-light) text-(--text-ink) mb-4 overflow-hidden pt-1">
                    <BubbyIcon className="h-14 w-14" />
                </div>

                <h1 className="text-2xl font-extrabold tracking-tight text-(--text-ink) mb-1 font-display">
                    Budget Bubbies
                </h1>
                {isMockMode ? (
                    <p className="text-xs font-medium text-(--text-muted) mb-6 text-center">
                        <button
                            type="button"
                            onClick={() => processPinSubmission("000000")}
                            className="font-semibold underline decoration-(--pastel-lilac) decoration-2 underline-offset-2 hover:text-(--text-ink) cursor-pointer"
                        >
                            Demo PIN: 000000
                        </button>
                    </p>
                ) : (
                    <div className="mb-6" />
                )}

                {/* Biometrics Quick Unlock Banner (When Enrolled) */}
                {biometricsEnrolled && (
                    <Button
                        size="lg"
                        className="mb-6 w-full"
                        data-testid="biometric-unlock-btn"
                        onClick={handleBiometricUnlock}
                        disabled={authLoading}
                        isLoading={isBiometricAuthenticating}
                        leftIcon={
                            <Fingerprint
                                className="h-5 w-5"
                                strokeWidth={2.5}
                            />
                        }
                    >
                        {isBiometricAuthenticating
                            ? "Scanning Biometrics..."
                            : "Biometric Unlock"}
                    </Button>
                )}

                {/* 6 PIN Indicator Dots */}
                <div
                    data-testid="pin-dots-container"
                    className={`flex items-center justify-center gap-3.5 mb-8 transition-transform duration-200 ${
                        isShaking
                            ? "animate-bounce text-(--accent-coral-ink)"
                            : ""
                    }`}
                >
                    {Array.from({ length: 6 }).map((_, idx) => {
                        const isFilled = idx < pin.length;
                        return (
                            <div
                                key={idx}
                                data-testid={`pin-dot-${idx}`}
                                className={`h-4.5 w-4.5 rounded-full border transition-press ${
                                    isFilled
                                        ? "scale-110 border-(--peony) bg-(--peony)"
                                        : "border-(--border-field) bg-(--bg-card)"
                                }`}
                            />
                        );
                    })}
                </div>

                {/* Biometric Error Display */}
                {biometricError && (
                    <div
                        data-testid="biometric-error-alert"
                        className="mb-4 w-full animate-enter"
                    >
                        <Alert variant="warning">{biometricError}</Alert>
                    </div>
                )}

                {/* Auth Error Display */}
                {authError && (
                    <div className="mb-6 w-full animate-enter">
                        <Alert variant="danger">{authError}</Alert>
                    </div>
                )}

                {/* Loading Spinner during authentication */}
                {authLoading && (
                    <div className="flex items-center gap-2 mb-6 text-(--text-muted) text-xs font-medium animate-enter">
                        <Loader2
                            className="h-4 w-4 animate-spin"
                            strokeWidth={2.5}
                        />
                        <span>Unlocking...</span>
                    </div>
                )}

                {/* Interactive Touch Numpad */}
                <div className="grid grid-cols-3 gap-3.5 w-full">
                    {numpadDigits.map((digit) => (
                        <button
                            key={digit}
                            type="button"
                            disabled={authLoading}
                            onClick={() => handleDigit(digit)}
                            aria-label={`Digit ${digit}`}
                            className="h-16 rounded-2xl bg-(--bg-card) border border-(--border-slab) text-2xl font-extrabold font-display text-(--text-ink) shadow-slab hover:brightness-98 active:scale-[0.97] active:bg-(--pastel-lilac-light) transition-press focus:outline-none focus-visible:ring-2 focus-visible:ring-(--peony) disabled:opacity-50 cursor-pointer"
                        >
                            {digit}
                        </button>
                    ))}

                    {/* Reset / Clear */}
                    <button
                        type="button"
                        disabled={authLoading || pin.length === 0}
                        onClick={handleClear}
                        aria-label="Clear PIN"
                        className="h-16 rounded-2xl border border-transparent text-(--text-muted) hover:text-(--text-ink) hover:bg-(--border-subtle)/60 active:scale-[0.97] transition-press flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-(--peony) disabled:opacity-30 cursor-pointer"
                    >
                        <RotateCcw className="h-5 w-5" strokeWidth={2.5} />
                    </button>

                    {/* Digit 0 */}
                    <button
                        type="button"
                        disabled={authLoading}
                        onClick={() => handleDigit("0")}
                        aria-label="Digit 0"
                        className="h-16 rounded-2xl bg-(--bg-card) border border-(--border-slab) text-2xl font-extrabold font-display text-(--text-ink) shadow-slab hover:brightness-98 active:scale-[0.97] active:bg-(--pastel-lilac-light) transition-press focus:outline-none focus-visible:ring-2 focus-visible:ring-(--peony) disabled:opacity-50 cursor-pointer"
                    >
                        0
                    </button>

                    {/* Backspace */}
                    <button
                        type="button"
                        disabled={authLoading || pin.length === 0}
                        onClick={handleBackspace}
                        aria-label="Backspace"
                        className="h-16 rounded-2xl border border-transparent text-(--text-muted) hover:text-(--text-ink) hover:bg-(--border-subtle)/60 active:scale-[0.97] transition-press flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-(--peony) disabled:opacity-30 cursor-pointer"
                    >
                        <Delete className="h-5 w-5" strokeWidth={2.5} />
                    </button>
                </div>

                {/* Biometrics Settings / Disable link */}
                {biometricsEnrolled ? (
                    <button
                        type="button"
                        data-testid="disable-biometrics-btn"
                        onClick={handleDisableBiometrics}
                        className="mt-6 text-xs font-semibold text-(--text-muted) hover:text-(--accent-coral-ink) transition-colors cursor-pointer"
                    >
                        Disable biometric unlock
                    </button>
                ) : null}

                {/* Legal links (public pages, reachable while logged out) */}
                <nav
                    aria-label="Legal"
                    data-testid="login-legal-links"
                    className="mt-6 flex items-center justify-center gap-4 text-xs font-semibold text-(--text-muted)"
                >
                    <a
                        href="/privacy"
                        className="inline-flex min-h-11 items-center underline decoration-(--pastel-lilac) decoration-2 underline-offset-2 hover:text-(--text-ink)"
                    >
                        Privacy
                    </a>
                    <a
                        href="/terms"
                        className="inline-flex min-h-11 items-center underline decoration-(--pastel-lilac) decoration-2 underline-offset-2 hover:text-(--text-ink)"
                    >
                        Terms
                    </a>
                </nav>
            </div>

            {/* Biometrics Enrollment Dialog */}
            <AnimatedModal
                isOpen={showEnrollPrompt}
                onClose={handleSkipEnrollment}
                maxWidth="max-w-sm"
            >
                <div className="flex flex-col min-h-0 flex-1 overflow-hidden p-6 text-center items-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-(--pastel-lilac-light) text-(--text-ink) mb-4">
                        <Fingerprint className="h-8 w-8" strokeWidth={2.5} />
                    </div>

                    <h2
                        id="enroll-biometrics-title"
                        className="text-lg font-bold text-(--text-ink) mb-2 font-display"
                    >
                        Enable Biometric Login?
                    </h2>

                    <p className="text-xs font-medium text-(--text-muted) mb-6 leading-relaxed">
                        Unlock faster with biometrics.
                    </p>

                    {enrollError && (
                        <Alert
                            variant="danger"
                            className="w-full mb-4 text-left"
                            onClose={() => setEnrollError(null)}
                        >
                            {enrollError}
                        </Alert>
                    )}

                    <div className="w-full flex flex-col gap-2.5">
                        <Button
                            size="lg"
                            className="w-full"
                            data-testid="confirm-enroll-biometrics-btn"
                            isLoading={isEnrolling}
                            onClick={handleConfirmEnrollment}
                            leftIcon={
                                <CheckCircle2
                                    className="h-4 w-4"
                                    strokeWidth={2.5}
                                />
                            }
                        >
                            {isEnrolling
                                ? "Enrolling Device..."
                                : "Enable Biometrics"}
                        </Button>
                        <Button
                            variant="secondary"
                            size="lg"
                            className="w-full"
                            data-testid="skip-enroll-biometrics-btn"
                            disabled={isEnrolling}
                            onClick={handleSkipEnrollment}
                        >
                            Skip for Now
                        </Button>
                    </div>
                </div>
            </AnimatedModal>
        </div>
    );
}

export default PinLoginScreen;
