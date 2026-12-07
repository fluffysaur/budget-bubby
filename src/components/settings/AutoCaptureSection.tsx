/**
 * Settings > Auto Capture: create and revoke the signed-in member's capture
 * tokens. A token is generated in the browser, shown once, and only its
 * SHA-256 hash is stored.
 */

import { useState } from "react";
import {
    BookOpen,
    ChevronRight,
    Copy,
    KeyRound,
    Plus,
    Smartphone,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
    financeService,
    isDemoModeActive,
} from "../../services/financeService";
import { isSupabaseConfigured } from "../../services/supabaseClient";
import { useCaptureTokensQuery } from "../../hooks/finance/inbox";
import { useCopyText } from "../../hooks/useCopyText";
import { keys } from "../../lib/queryKeys";
import { useLoggedInMember } from "../../hooks/useLoggedInMember";
import {
    getCaptureEndpointUrl,
    formatLastUsed,
} from "../../lib/capture/endpoint";
import { MAX_ACTIVE_CAPTURE_TOKENS } from "../../services/inbox/inboxErrors";
import type { CaptureToken } from "../../types/finance";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { ConfirmModal } from "../ui/ConfirmModal";
import { Input } from "../ui/Input";
import { TruncatedText } from "../ui/TruncatedText";
import { CaptureSetupWizardModal } from "./CaptureSetupWizardModal";

export interface AutoCaptureSectionProps {
    memberId?: string;
    /** Hide the "Auto Capture" heading when the page already titles it. */
    hideHeading?: boolean;
}

const EMPTY_TOKENS: CaptureToken[] = [];

function CopyRow({
    label,
    value,
    testId,
}: {
    label: string;
    value: string;
    testId: string;
}) {
    const { copied, handleCopy } = useCopyText(value);
    return (
        <div>
            <span className="text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                {label}
            </span>
            <div className="mt-1 flex items-center gap-2">
                <code
                    data-testid={testId}
                    className="min-w-0 flex-1 select-all break-all rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) px-3 py-2 font-mono text-xs text-(--text-ink)"
                >
                    {value}
                </code>
                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="shrink-0"
                    onClick={handleCopy}
                    leftIcon={
                        <Copy className="h-3.5 w-3.5" strokeWidth={2.5} />
                    }
                >
                    {copied ? "Copied" : "Copy"}
                </Button>
            </div>
        </div>
    );
}

export function AutoCaptureSection({
    memberId,
    hideHeading = false,
}: AutoCaptureSectionProps) {
    const queryClient = useQueryClient();
    const { me } = useLoggedInMember();
    const targetMemberId = memberId || me?.id;
    const { data, isLoading } = useCaptureTokensQuery(targetMemberId);
    const available = data?.available ?? true;
    const tokens = data?.tokens ?? EMPTY_TOKENS;

    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [label, setLabel] = useState("");
    const [newToken, setNewToken] = useState<string | null>(null);
    const [createError, setCreateError] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [revokeTarget, setRevokeTarget] = useState<CaptureToken | null>(null);
    const [isRevoking, setIsRevoking] = useState(false);
    const [isWizardOpen, setIsWizardOpen] = useState(false);
    const [wizardToken, setWizardToken] = useState<string | null>(null);

    const endpoint = getCaptureEndpointUrl();
    const isDemo = isDemoModeActive() || !isSupabaseConfigured();
    const atLimit = tokens.length >= MAX_ACTIVE_CAPTURE_TOKENS;

    const refresh = () =>
        queryClient.invalidateQueries({ queryKey: keys.inbox.all });

    const openCreate = () => {
        setLabel("");
        setNewToken(null);
        setCreateError(null);
        setIsCreateOpen(true);
    };

    const closeCreate = () => {
        // Drop the plaintext from memory
        setNewToken(null);
        setIsCreateOpen(false);
    };

    const openWizard = () => {
        setWizardToken(null);
        setIsWizardOpen(true);
    };

    const openWizardWithToken = () => {
        const tokenToKeep = newToken;
        setNewToken(null);
        setIsCreateOpen(false);
        setWizardToken(tokenToKeep);
        setIsWizardOpen(true);
    };

    const closeWizard = () => {
        // Drop any freshly created token from memory when leaving the wizard
        setWizardToken(null);
        setIsWizardOpen(false);
    };

    const createTokenForDevice = async (deviceName: string) => {
        const { token } = await financeService.createCaptureToken(
            deviceName,
            targetMemberId,
        );
        await refresh();
        return token;
    };

    const handleCreate = async () => {
        setCreateError(null);
        setIsCreating(true);
        try {
            const token = await createTokenForDevice(label);
            setNewToken(token);
        } catch (err) {
            setCreateError(
                err instanceof Error
                    ? err.message
                    : "Couldn't create the token.",
            );
        } finally {
            setIsCreating(false);
        }
    };

    const handleRevoke = async () => {
        if (!revokeTarget) return;
        setIsRevoking(true);
        try {
            await financeService.revokeCaptureToken(revokeTarget.id);
            await refresh();
            setRevokeTarget(null);
        } finally {
            setIsRevoking(false);
        }
    };

    return (
        <div data-testid="auto-capture-section">
            {!hideHeading && (
                <h4 className="mb-3 font-display text-xs font-black uppercase tracking-wider text-(--text-muted)">
                    Auto Capture
                </h4>
            )}

            <div className="space-y-3 rounded-2xl border-2 border-(--border-ink) bg-(--bg-cream) p-3.5 shadow-cute-sm">
                <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) bg-(--pastel-mint-light) shadow-cute-sm">
                        <Smartphone
                            className="h-4 w-4 text-(--text-ink)"
                            strokeWidth={2.5}
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <span className="text-xs font-bold text-(--text-ink)">
                            Phone Tokens
                        </span>
                        <p className="mt-0.5 text-[11px] font-medium text-(--text-muted)">
                            Card taps show up as auto-logged to sort
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="shrink-0"
                        onClick={openCreate}
                        disabled={!available || atLimit || isLoading}
                        leftIcon={
                            <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                        }
                    >
                        New Token
                    </Button>
                </div>

                {!available && (
                    <Alert variant="info" title="Not available">
                        Needs backend update.
                    </Alert>
                )}
                {available && isDemo && (
                    <Alert variant="info" title="Demo mode">
                        Tokens save locally here. Connect Supabase for live
                        phone capture.
                    </Alert>
                )}

                {tokens.length > 0 && (
                    <ul className="space-y-2" aria-label="Capture tokens">
                        {tokens.map((t) => (
                            <li
                                key={t.id}
                                className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-(--border-ink) bg-(--bg-card) px-3 py-2"
                            >
                                <KeyRound
                                    className="h-4 w-4 shrink-0 text-(--text-muted)"
                                    strokeWidth={2.5}
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-(--text-ink)">
                                        <TruncatedText
                                            text={t.label}
                                            className="min-w-0"
                                        />
                                        <span className="shrink-0 font-mono text-(--text-muted)">
                                            •••• {t.token_hint}
                                        </span>
                                    </div>
                                    <p className="text-xs text-(--text-muted)">
                                        {formatLastUsed(t.last_used_at)}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="shrink-0"
                                    onClick={() => setRevokeTarget(t)}
                                    aria-label={`Revoke ${t.label} token`}
                                >
                                    Revoke
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}

                {!newToken && endpoint && (
                    <CopyRow
                        label="Endpoint"
                        value={endpoint}
                        testId="capture-endpoint"
                    />
                )}

                <button
                    type="button"
                    onClick={openWizard}
                    data-testid="open-capture-setup-wizard"
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl border-2 border-(--border-ink) bg-(--bg-card) px-3 py-2 text-left transition-press hover:bg-(--bg-canvas) active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
                >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-(--border-ink) bg-(--pastel-lilac-light)">
                        <BookOpen
                            className="h-4 w-4 text-(--text-ink)"
                            strokeWidth={2.5}
                        />
                    </div>
                    <div className="min-w-0 flex-1">
                        <span className="block text-xs font-bold text-(--text-ink)">
                            Setup Guide
                        </span>
                        <span className="block text-[11px] font-medium text-(--text-muted)">
                            Step-by-step for iPhone or Android
                        </span>
                    </div>
                    <ChevronRight
                        className="h-4 w-4 shrink-0 text-(--text-muted)"
                        strokeWidth={2.5}
                    />
                </button>
            </div>

            <AnimatedModal
                isOpen={isCreateOpen}
                onClose={closeCreate}
                maxWidth="max-w-md"
            >
                <ModalHeader
                    title="New Token"
                    icon={
                        <KeyRound className="h-4.5 w-4.5" strokeWidth={2.5} />
                    }
                    iconBgColor="bg-(--pastel-mint-light)"
                    onClose={closeCreate}
                />
                <ModalBody>
                    {createError && (
                        <Alert variant="danger" title="Couldn't create">
                            {createError}
                        </Alert>
                    )}
                    {newToken ? (
                        <>
                            <Alert variant="warning" title="Shown once">
                                Copy it now.
                            </Alert>
                            <CopyRow
                                label="Token"
                                value={newToken}
                                testId="new-capture-token"
                            />
                            {endpoint && (
                                <CopyRow
                                    label="Endpoint"
                                    value={endpoint}
                                    testId="capture-endpoint"
                                />
                            )}
                        </>
                    ) : (
                        <Input
                            label="Device name"
                            placeholder="e.g. My Phone"
                            value={label}
                            maxLength={40}
                            onChange={(e) => setLabel(e.target.value)}
                        />
                    )}
                </ModalBody>
                <ModalFooter>
                    {newToken ? (
                        <>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={closeCreate}
                            >
                                Done
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                onClick={openWizardWithToken}
                            >
                                Open Setup Guide
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={closeCreate}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                onClick={handleCreate}
                                isLoading={isCreating}
                                disabled={!label.trim()}
                            >
                                Create
                            </Button>
                        </>
                    )}
                </ModalFooter>
            </AnimatedModal>

            <CaptureSetupWizardModal
                isOpen={isWizardOpen}
                onClose={closeWizard}
                endpoint={endpoint}
                token={wizardToken}
                canCreateToken={available && !atLimit && !isLoading}
                onCreateToken={createTokenForDevice}
            />

            <ConfirmModal
                isOpen={Boolean(revokeTarget)}
                onClose={() => setRevokeTarget(null)}
                onConfirm={handleRevoke}
                title="Revoke Token?"
                confirmLabel="Revoke"
                variant="danger"
                isLoading={isRevoking}
            >
                The Shortcut using •••• {revokeTarget?.token_hint} stops
                working.
            </ConfirmModal>
        </div>
    );
}

export default AutoCaptureSection;
