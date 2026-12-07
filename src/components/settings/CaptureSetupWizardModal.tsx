/**
 * Step-by-step Auto Capture setup wizard for iPhone (Apple Intelligence or
 * manual Shortcuts) and Android (MacroDroid).
 */

import React, { useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Smartphone } from "lucide-react";
import {
    ANDROID_AMOUNT_REGEX,
    ANDROID_MACRO_BODY,
    FALLBACK_CAPTURE_ENDPOINT,
    buildIosShortcutPrompt,
    detectCapturePlatform,
    type CapturePlatform,
} from "../../lib/capture/setupGuide";
import { useCopyText } from "../../hooks/useCopyText";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { SegmentedTabs, type TabItem } from "../ui/SegmentedTabs";

export interface CaptureSetupWizardModalProps {
    isOpen: boolean;
    onClose: () => void;
    endpoint: string | null;
    token?: string | null;
    canCreateToken?: boolean;
    onCreateToken?: (label: string) => Promise<string>;
}

type IosSetupMode = "ai" | "manual";

interface WizardStep {
    title: string;
    summary: string;
    content: React.ReactNode;
}

interface KeyValueItem {
    label: string;
    value: string;
    copyValue?: string;
    mono?: boolean;
}

const PLATFORM_TABS: TabItem<CapturePlatform>[] = [
    { id: "ios", label: "iPhone" },
    { id: "android", label: "Android" },
];

function InlineCopyButton({ label, value }: { label: string; value: string }) {
    const { copied, handleCopy } = useCopyText(value);
    return (
        <Button
            type="button"
            variant="secondary"
            size="sm"
            className="shrink-0"
            onClick={handleCopy}
            aria-label={`Copy ${label}`}
            leftIcon={
                copied ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={2.5} />
                )
            }
        >
            {copied ? "Copied" : "Copy"}
        </Button>
    );
}

function KeyValueList({ items }: { items: KeyValueItem[] }) {
    return (
        <dl className="divide-y divide-(--border-ink)/15 rounded-xl border-2 border-(--border-ink) bg-(--bg-cream)">
            {items.map((item) => (
                <div
                    key={item.label}
                    className="flex items-center justify-between gap-2.5 px-3 py-2"
                >
                    <div className="min-w-0 flex-1">
                        <dt className="text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                            {item.label}
                        </dt>
                        <dd
                            className={`mt-0.5 wrap-break-word text-xs font-semibold text-(--text-ink) ${
                                item.mono ? "font-mono text-[11px]" : ""
                            }`}
                        >
                            {item.value}
                        </dd>
                    </div>
                    {item.copyValue && (
                        <InlineCopyButton
                            label={item.label}
                            value={item.copyValue}
                        />
                    )}
                </div>
            ))}
        </dl>
    );
}

function CopyCodeBlock({
    label,
    value,
    testId,
    wrap = false,
}: {
    label: string;
    value: string;
    testId: string;
    wrap?: boolean;
}) {
    return (
        <div>
            <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                    {label}
                </span>
                <InlineCopyButton label={label} value={value} />
            </div>
            <pre
                className={`mt-1.5 rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) px-3 py-2 font-mono text-[11px] leading-relaxed text-(--text-ink) ${
                    wrap
                        ? "whitespace-pre-wrap wrap-break-word"
                        : "overflow-x-auto"
                }`}
            >
                <code data-testid={testId} className="select-all">
                    {value}
                </code>
            </pre>
        </div>
    );
}

function IosAiPromptStep({
    endpoint,
    token,
    showPreview,
    onTogglePreview,
}: {
    endpoint: string | null;
    token?: string | null;
    showPreview: boolean;
    onTogglePreview: () => void;
}) {
    const prompt = buildIosShortcutPrompt(endpoint, token);
    const { copied, handleCopy } = useCopyText(prompt);

    return (
        <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleCopy}
                    aria-label="Copy Describe a shortcut prompt"
                    leftIcon={
                        copied ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        ) : (
                            <Copy className="h-3.5 w-3.5" strokeWidth={2.5} />
                        )
                    }
                >
                    {copied ? "Copied" : "Copy AI Prompt"}
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onTogglePreview}
                    leftIcon={
                        showPreview ? (
                            <EyeOff className="h-3.5 w-3.5" strokeWidth={2.5} />
                        ) : (
                            <Eye className="h-3.5 w-3.5" strokeWidth={2.5} />
                        )
                    }
                >
                    {showPreview ? "Hide prompt" : "Preview prompt"}
                </Button>
                {token ? (
                    <Badge variant="mint" size="sm">
                        Includes your token
                    </Badge>
                ) : (
                    <span className="text-[11px] font-medium text-(--text-muted)">
                        Go back to Step 1 to create a token, or replace{" "}
                        <code className="font-mono">YOUR_TOKEN</code> after
                        pasting.
                    </span>
                )}
            </div>

            {showPreview && (
                <pre className="whitespace-pre-wrap wrap-break-word rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) px-3 py-2 font-mono text-[11px] leading-relaxed text-(--text-ink)">
                    <code
                        data-testid="ios-shortcut-prompt"
                        className="select-all"
                    >
                        {prompt}
                    </code>
                </pre>
            )}
        </div>
    );
}

function buildSteps({
    platform,
    iosMode,
    endpoint,
    token,
    canCreateToken,
    hasTokenCreator,
    deviceLabel,
    onDeviceLabelChange,
    onCreateTokenClick,
    isCreatingToken,
    tokenError,
    showPromptPreview,
    onTogglePromptPreview,
}: {
    platform: CapturePlatform;
    iosMode: IosSetupMode;
    endpoint: string | null;
    token?: string | null;
    canCreateToken: boolean;
    hasTokenCreator: boolean;
    deviceLabel: string;
    onDeviceLabelChange: (next: string) => void;
    onCreateTokenClick: () => void;
    isCreatingToken: boolean;
    tokenError: string | null;
    showPromptPreview: boolean;
    onTogglePromptPreview: () => void;
}): WizardStep[] {
    const resolvedEndpoint = endpoint ?? FALLBACK_CAPTURE_ENDPOINT;
    const bearerValue = `Bearer ${token ?? "YOUR_TOKEN"}`;

    const tokenStep: WizardStep = {
        title: "Create a Token",
        summary:
            "Name your phone and create a private key so it can send purchases to Budget Bubby.",
        content: token ? (
            <div className="space-y-2.5">
                <Alert variant="success" title="Token ready">
                    Shown once — it is already filled into the next steps for
                    you.
                </Alert>
                <div className="flex items-center gap-2.5 rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) px-3 py-2">
                    <KeyRound
                        className="h-4 w-4 shrink-0 text-(--text-muted)"
                        strokeWidth={2.5}
                    />
                    <code
                        data-testid="wizard-capture-token"
                        className="min-w-0 flex-1 truncate select-all font-mono text-xs font-bold text-(--text-ink)"
                    >
                        {token}
                    </code>
                    <InlineCopyButton label="Token" value={token} />
                </div>
            </div>
        ) : canCreateToken && hasTokenCreator ? (
            <div className="space-y-2.5">
                <Input
                    label="Device name"
                    sizeVariant="sm"
                    maxLength={40}
                    value={deviceLabel}
                    onChange={(e) => onDeviceLabelChange(e.target.value)}
                    placeholder="e.g. My Phone"
                    error={tokenError ?? undefined}
                />
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={onCreateTokenClick}
                        isLoading={isCreatingToken}
                        disabled={!deviceLabel.trim()}
                    >
                        Create Token
                    </Button>
                    <span className="text-[11px] font-medium text-(--text-muted)">
                        Already have a token? Tap Next to skip.
                    </span>
                </div>
            </div>
        ) : (
            <Alert variant="info" title="Token limit reached">
                Tap Next to continue with an existing token, or revoke an old
                one first.
            </Alert>
        ),
    };

    if (platform === "android") {
        return [
            tokenStep,
            {
                title: "Pick Your Apps",
                summary:
                    "Install MacroDroid, allow Notification access, and turn off battery optimisation.",
                content: (
                    <KeyValueList
                        items={[
                            {
                                label: "Trigger",
                                value: "Device Events › Notification Received",
                            },
                            {
                                label: "Select Application(s)",
                                value: "Google Wallet, Messages, and your bank apps",
                            },
                        ]}
                    />
                ),
            },
            {
                title: "Filter Amounts",
                summary:
                    "In Text Content, choose Matches and check Enable regular expression matching.",
                content: (
                    <CopyCodeBlock
                        label="Amount filter regex"
                        value={ANDROID_AMOUNT_REGEX}
                        testId="android-amount-regex"
                    />
                ),
            },
            {
                title: "Add HTTP Request",
                summary: "Add Connectivity › HTTP Request with these settings.",
                content: (
                    <div className="space-y-3">
                        <KeyValueList
                            items={[
                                {
                                    label: "URL",
                                    value: resolvedEndpoint,
                                    copyValue: resolvedEndpoint,
                                    mono: true,
                                },
                                { label: "Method", value: "POST", mono: true },
                                {
                                    label: "Authorization",
                                    value: bearerValue,
                                    copyValue: bearerValue,
                                    mono: true,
                                },
                                {
                                    label: "Data Type",
                                    value: "application/json",
                                    mono: true,
                                },
                            ]}
                        />
                        <CopyCodeBlock
                            label="MacroDroid JSON"
                            value={ANDROID_MACRO_BODY}
                            testId="android-macro-json"
                        />
                    </div>
                ),
            },
            {
                title: "Test With S$1",
                summary:
                    "Save the macro and pay S$1. OTPs and incoming money are skipped; duplicate alerts across Wallet, Messages, and bank apps merge automatically.",
                content: (
                    <Alert variant="success" title="Ready to test">
                        Your S$1 test lands in Auto-logged within seconds.
                    </Alert>
                ),
            },
        ];
    }

    if (iosMode === "ai") {
        return [
            tokenStep,
            {
                title: "Copy AI Prompt",
                summary:
                    "Open Shortcuts › + › Describe a shortcut and paste this prompt.",
                content: (
                    <IosAiPromptStep
                        endpoint={endpoint}
                        token={token}
                        showPreview={showPromptPreview}
                        onTogglePreview={onTogglePromptPreview}
                    />
                ),
            },
            {
                title: "Check & Fix Gaps",
                summary:
                    "Make sure Apple Intelligence set all triggers, headers, and fields.",
                content: (
                    <div className="space-y-2.5">
                        <KeyValueList
                            items={[
                                {
                                    label: "Triggers (or)",
                                    value: "Wallet (Any Card) or Notification (bank apps)",
                                },
                                {
                                    label: "Run",
                                    value: "Automation on, Notify off",
                                },
                                {
                                    label: "Get Contents of URL",
                                    value: "Method POST, Authorization header, JSON fields",
                                },
                                {
                                    label: "Skip",
                                    value: "No Format Date / occurred_at, no SMS or email",
                                },
                            ]}
                        />
                        <Alert variant="info" title="Missing a field?">
                            Tap <strong>Describe a change</strong> to fix the
                            method, header, or JSON fields.
                        </Alert>
                    </div>
                ),
            },
            {
                title: "Test With S$1",
                summary:
                    "Pay S$1 with Apple Pay or a bank-alert card. It lands in Auto-logged within seconds.",
                content: (
                    <Alert variant="success" title="Ready to test">
                        Discard the test item in Auto-logged after checking.
                    </Alert>
                ),
            },
        ];
    }

    return [
        tokenStep,
        {
            title: "Add Triggers",
            summary:
                'Open Shortcuts › + and add one automation with two triggers joined by "or".',
            content: (
                <KeyValueList
                    items={[
                        { label: "Trigger 1", value: "Wallet (Any Card)" },
                        {
                            label: "Trigger 2",
                            value: "Notification (your bank apps)",
                        },
                        { label: "Run", value: "Automation on, Notify off" },
                        { label: "Skip", value: "No SMS or email triggers" },
                    ]}
                />
            ),
        },
        {
            title: "Wallet Branch (If)",
            summary:
                "Add If Wallet Amount has any value → Get Contents of URL.",
            content: (
                <KeyValueList
                    items={[
                        {
                            label: "URL",
                            value: resolvedEndpoint,
                            copyValue: resolvedEndpoint,
                            mono: true,
                        },
                        { label: "Method", value: "POST", mono: true },
                        {
                            label: "Authorization",
                            value: bearerValue,
                            copyValue: bearerValue,
                            mono: true,
                        },
                        {
                            label: "JSON Body",
                            value: "amount = Wallet Amount, merchant = Wallet Merchant, card = Wallet Card, source = wallet",
                        },
                    ]}
                />
            ),
        },
        {
            title: "Bank Alert Branch",
            summary:
                "Otherwise → Get Contents of URL (same URL, POST, Authorization header).",
            content: (
                <div className="space-y-2.5">
                    <KeyValueList
                        items={[
                            { label: "raw_text", value: "Notification Body" },
                            { label: "title", value: "Notification Title" },
                            { label: "app", value: "Notification App" },
                        ]}
                    />
                    <p className="text-[11px] font-medium text-(--text-muted)">
                        No Format Date or occurred_at needed — the server
                        timestamps captures automatically.
                    </p>
                </div>
            ),
        },
        {
            title: "Test With S$1",
            summary:
                "Tap Done and pay S$1 with Apple Pay or a bank-alert card. It lands in Auto-logged.",
            content: (
                <Alert variant="success" title="Ready to test">
                    Discard the test item in Auto-logged after checking.
                </Alert>
            ),
        },
    ];
}

export function CaptureSetupWizardModal({
    isOpen,
    onClose,
    endpoint,
    token,
    canCreateToken = false,
    onCreateToken,
}: CaptureSetupWizardModalProps) {
    const [platform, setPlatform] = useState<CapturePlatform>(() =>
        detectCapturePlatform(),
    );
    const [iosMode, setIosMode] = useState<IosSetupMode>("ai");
    const [stepIndex, setStepIndex] = useState(() => (token ? 1 : 0));
    const [showPromptPreview, setShowPromptPreview] = useState(false);
    const [createdToken, setCreatedToken] = useState<string | null>(null);
    const [deviceLabel, setDeviceLabel] = useState("");
    const [isCreatingToken, setIsCreatingToken] = useState(false);
    const [tokenError, setTokenError] = useState<string | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setPlatform(detectCapturePlatform());
        setIosMode("ai");
        setStepIndex(token ? 1 : 0);
        setShowPromptPreview(false);
        setCreatedToken(null);
        setDeviceLabel("");
        setIsCreatingToken(false);
        setTokenError(null);
    }, [isOpen, token]);

    const activeToken = token ?? createdToken;

    const handleCreateInWizard = async () => {
        if (!onCreateToken || !deviceLabel.trim()) return;
        setTokenError(null);
        setIsCreatingToken(true);
        try {
            const freshToken = await onCreateToken(deviceLabel.trim());
            setCreatedToken(freshToken);
        } catch (err) {
            setTokenError(
                err instanceof Error
                    ? err.message
                    : "Couldn't create the token.",
            );
        } finally {
            setIsCreatingToken(false);
        }
    };

    const steps = buildSteps({
        platform,
        iosMode,
        endpoint,
        token: activeToken,
        canCreateToken,
        hasTokenCreator: Boolean(onCreateToken),
        deviceLabel,
        onDeviceLabelChange: setDeviceLabel,
        onCreateTokenClick: handleCreateInWizard,
        isCreatingToken,
        tokenError,
        showPromptPreview,
        onTogglePromptPreview: () => setShowPromptPreview((prev) => !prev),
    });
    const safeIndex = Math.min(stepIndex, steps.length - 1);
    const currentStep = steps[safeIndex];
    const isLastStep = safeIndex === steps.length - 1;

    const handlePlatformChange = (nextPlatform: CapturePlatform) => {
        setPlatform(nextPlatform);
        setStepIndex(activeToken ? 1 : 0);
        setShowPromptPreview(false);
    };

    const handleToggleIosMode = () => {
        setIosMode((prev) => (prev === "ai" ? "manual" : "ai"));
        setStepIndex(activeToken ? 1 : 0);
        setShowPromptPreview(false);
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-lg"
            data-testid="capture-setup-wizard"
        >
            <ModalHeader
                title="Setup Guide"
                icon={<Smartphone className="h-4.5 w-4.5" strokeWidth={2.5} />}
                iconBgColor="bg-(--pastel-lilac-light)"
                onClose={onClose}
            />
            <ModalBody>
                <div className="space-y-3">
                    <SegmentedTabs
                        tabs={PLATFORM_TABS}
                        activeTab={platform}
                        onChange={handlePlatformChange}
                        ariaLabel="Phone platform"
                        size="sm"
                        accent="lilac"
                    />

                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
                            <span>
                                Step {safeIndex + 1} of {steps.length}
                            </span>
                            <span>{currentStep.title}</span>
                        </div>
                        <div className="grid grid-flow-col gap-1.5">
                            {steps.map((step, idx) => (
                                <button
                                    key={step.title}
                                    type="button"
                                    onClick={() => setStepIndex(idx)}
                                    aria-label={`Step ${idx + 1}: ${step.title}`}
                                    aria-current={
                                        idx === safeIndex ? "step" : undefined
                                    }
                                    className={`h-2 rounded-full border border-(--border-ink) transition-colors cursor-pointer ${
                                        idx <= safeIndex
                                            ? "bg-(--pastel-lilac)"
                                            : "bg-(--bg-cream)"
                                    }`}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="flex h-76 sm:h-80 flex-col justify-between gap-3 overflow-y-auto rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) p-3.5 shadow-cute-sm">
                        <div className="space-y-2.5">
                            <div>
                                <h3 className="font-display text-sm font-black text-(--text-ink)">
                                    {safeIndex + 1}. {currentStep.title}
                                </h3>
                                <p className="mt-0.5 text-xs font-medium text-(--text-muted)">
                                    {currentStep.summary}
                                </p>
                            </div>
                            {currentStep.content}
                        </div>

                        {platform === "ios" && (
                            <div className="border-t border-(--border-ink)/15 pt-2">
                                <button
                                    type="button"
                                    onClick={handleToggleIosMode}
                                    className="text-left text-xs font-bold text-(--text-muted) underline decoration-(--border-ink)/40 underline-offset-2 hover:text-(--text-ink) cursor-pointer"
                                >
                                    {iosMode === "ai"
                                        ? "No Apple Intelligence? Switch to manual steps"
                                        : "Have Apple Intelligence? Use AI prompt"}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </ModalBody>
            <ModalFooter>
                <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                        setStepIndex((prev) => Math.max(0, prev - 1))
                    }
                    disabled={safeIndex === 0}
                >
                    Back
                </Button>
                <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                        if (isLastStep) {
                            onClose();
                        } else {
                            setStepIndex((prev) =>
                                Math.min(steps.length - 1, prev + 1),
                            );
                        }
                    }}
                >
                    {isLastStep ? "Done" : "Next"}
                </Button>
            </ModalFooter>
        </AnimatedModal>
    );
}
