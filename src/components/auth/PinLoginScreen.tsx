/**
 * Minimalist 6-digit PIN Lock Screen with WebAuthn Biometric Authentication.
 * Unlocks Budget Bubby directly based on the user's unique 6-digit PIN or Touch ID / Face ID.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
    Delete,
    RotateCcw,
    AlertCircle,
    Loader2,
    Fingerprint,
    CheckCircle2,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { BubbyIcon } from "../ui/BubbyIcon";
import { AnimatedModal } from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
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
                <div className="flex h-16 w-16 items-end justify-center rounded-3xl bg-(--accent-lilac) border-2 border-(--border-ink) text-(--text-on-pastel) mb-4 shadow-cute overflow-hidden pt-1">
                    <BubbyIcon className="h-14 w-14" />
                </div>

                <h1 className="text-2xl font-black tracking-tight text-(--text-ink) mb-1 font-display">
                    Budget Bubbies
                </h1>
                {isMockMode ? (
                    <p className="text-xs font-semibold text-(--text-muted) mb-6 text-center">
                        <button
                            type="button"
                            onClick={() => processPinSubmission("000000")}
                            className="font-bold underline decoration-(--pastel-lilac) decoration-2 underline-offset-2 hover:text-(--text-ink) cursor-pointer"
                        >
                            Demo PIN: 000000
                        </button>
                    </p>
                ) : (
                    <div className="mb-6" />
                )}

                {/* Biometrics Quick Unlock Banner (When Enrolled) */}
                {biometricsEnrolled && (
                    <button
                        type="button"
                        data-testid="biometric-unlock-btn"
                        onClick={handleBiometricUnlock}
                        disabled={authLoading || isBiometricAuthenticating}
                        className="w-full flex items-center justify-center gap-2.5 py-3 px-4 mb-6 rounded-2xl bg-(--pastel-butter) hover:bg-amber-300 border-2 border-(--border-ink) text-(--text-on-pastel) font-bold text-sm shadow-cute-sm active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-press cursor-pointer disabled:opacity-50"
                    >
                        {isBiometricAuthenticating ? (
                            <>
                                <Loader2 className="h-5 w-5 animate-spin text-(--text-ink)" />
                                <span>Scanning Biometrics...</span>
                            </>
                        ) : (
                            <>
                                <Fingerprint
                                    className="h-5 w-5 text-(--text-ink)"
                                    strokeWidth={2.5}
                                />
                                <span>Biometric Unlock</span>
                            </>
                        )}
                    </button>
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
                                className={`h-4.5 w-4.5 rounded-full border-2 border-(--border-ink) transition-press ${
                                    isFilled
                                        ? "bg-emerald-400 scale-110 shadow-cute-sm"
                                        : "bg-(--bg-card)"
                                }`}
                            />
                        );
                    })}
                </div>

                {/* Biometric Error Display */}
                {biometricError && (
                    <div
                        role="alert"
                        data-testid="biometric-error-alert"
                        className="flex items-center gap-2 mb-4 px-3.5 py-2 rounded-xl bg-amber-50 border-2 border-(--border-ink) text-amber-900 text-xs font-bold shadow-cute-sm animate-enter"
                    >
                        <AlertCircle
                            className="h-4 w-4 shrink-0"
                            strokeWidth={2.5}
                        />
                        <span>{biometricError}</span>
                    </div>
                )}

                {/* Auth Error Display */}
                {authError && (
                    <div
                        role="alert"
                        className="flex items-center gap-2 mb-6 px-3.5 py-2 rounded-xl bg-(--accent-coral-subtle) border-2 border-(--border-ink) text-(--accent-coral-ink) text-xs font-bold shadow-cute-sm animate-enter"
                    >
                        <AlertCircle
                            className="h-4 w-4 shrink-0"
                            strokeWidth={2.5}
                        />
                        <span>{authError}</span>
                    </div>
                )}

                {/* Loading Spinner during authentication */}
                {authLoading && (
                    <div className="flex items-center gap-2 mb-6 text-purple-700 dark:text-(--pastel-lilac) text-xs font-bold animate-enter">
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
                            className="h-16 rounded-2xl bg-(--bg-card) border-2 border-(--border-ink) text-2xl font-black font-display text-(--text-ink) shadow-cute-sm hover:bg-(--bg-cream) active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-press focus:outline-none focus:ring-2 focus:ring-(--pastel-lilac) disabled:opacity-50 cursor-pointer"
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
                        className="h-16 rounded-2xl bg-(--bg-cream) border-2 border-(--border-ink) text-(--text-muted) hover:text-(--text-ink) hover:bg-(--bg-card) active:translate-x-0.5 active:translate-y-0.5 active:shadow-none shadow-cute-sm transition-press flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-(--pastel-lilac) disabled:opacity-30 cursor-pointer"
                    >
                        <RotateCcw className="h-5 w-5" strokeWidth={2.5} />
                    </button>

                    {/* Digit 0 */}
                    <button
                        type="button"
                        disabled={authLoading}
                        onClick={() => handleDigit("0")}
                        aria-label="Digit 0"
                        className="h-16 rounded-2xl bg-(--bg-card) border-2 border-(--border-ink) text-2xl font-black font-display text-(--text-ink) shadow-cute-sm hover:bg-(--bg-cream) active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-press focus:outline-none focus:ring-2 focus:ring-(--pastel-lilac) disabled:opacity-50 cursor-pointer"
                    >
                        0
                    </button>

                    {/* Backspace */}
                    <button
                        type="button"
                        disabled={authLoading || pin.length === 0}
                        onClick={handleBackspace}
                        aria-label="Backspace"
                        className="h-16 rounded-2xl bg-(--bg-cream) border-2 border-(--border-ink) text-(--text-muted) hover:text-(--text-ink) hover:bg-(--bg-card) active:translate-x-0.5 active:translate-y-0.5 active:shadow-none shadow-cute-sm transition-press flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-(--pastel-lilac) disabled:opacity-30 cursor-pointer"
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
                        className="mt-6 text-xs font-bold text-(--text-muted) hover:text-(--accent-coral-ink) transition-colors cursor-pointer"
                    >
                        Disable biometric unlock
                    </button>
                ) : null}

                {/* Legal links (public pages, reachable while logged out) */}
                <nav
                    aria-label="Legal"
                    data-testid="login-legal-links"
                    className="mt-6 flex items-center justify-center gap-4 text-xs font-bold text-(--text-muted)"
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
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-(--pastel-lilac) text-(--text-on-pastel) mb-4 border-2 border-(--border-ink) shadow-cute-sm">
                        <Fingerprint className="h-8 w-8" strokeWidth={2.5} />
                    </div>

                    <h2
                        id="enroll-biometrics-title"
                        className="text-lg font-black text-(--text-ink) mb-2 font-display"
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
                        <button
                            type="button"
                            data-testid="confirm-enroll-biometrics-btn"
                            disabled={isEnrolling}
                            onClick={handleConfirmEnrollment}
                            className="w-full py-3 rounded-xl bg-(--pastel-lilac) hover:bg-(--pastel-lilac-dark) text-(--text-on-pastel) text-xs font-black border-2 border-(--border-ink) shadow-cute-sm active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-press flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                            {isEnrolling ? (
                                <>
                                    <Loader2
                                        className="h-4 w-4 animate-spin"
                                        strokeWidth={2.5}
                                    />
                                    <span>Enrolling Device...</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircle2
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                    <span>Enable Biometrics</span>
                                </>
                            )}
                        </button>

                        <button
                            type="button"
                            data-testid="skip-enroll-biometrics-btn"
                            disabled={isEnrolling}
                            onClick={handleSkipEnrollment}
                            className="w-full py-2.5 rounded-xl bg-(--bg-cream) hover:bg-(--pastel-cream) border-2 border-(--border-subtle) text-(--text-ink) text-xs font-bold transition-colors cursor-pointer"
                        >
                            Skip for Now
                        </button>
                    </div>
                </div>
            </AnimatedModal>
        </div>
    );
}

export default PinLoginScreen;
