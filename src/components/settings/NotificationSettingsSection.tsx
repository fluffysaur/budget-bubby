/**
 * Settings > Notifications: push master row (with quiet hours), the ten
 * category toggles, then Reset to Defaults. A card's own settings (due days,
 * times, thresholds, payday) open inside it while its switch is on.
 */

import {
    CreditCard,
    CalendarClock,
    Flame,
    Landmark,
    Users,
    AlertTriangle,
    Target,
    BookOpen,
    PiggyBank,
    RotateCcw,
} from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { collapse } from "../../lib/motion";
import type { NotificationPrefsState } from "../../hooks/useNotificationPrefs";
import type { NotificationPreferences } from "../../types/finance";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { PushNotificationRow } from "./PushNotificationRow";
import {
    BudgetWarningSetting,
    CcDueDaysSetting,
    CheckinTimeSetting,
    FundingTimingSetting,
    QuietHoursSetting,
    SettlementCapSetting,
} from "./NotificationCardSettings";
import { SettingsSwitch } from "./SettingsSwitch";

interface CategoryToggleRowProps {
    icon: React.ReactNode;
    title: string;
    description: string;
    isChecked: boolean;
    testId: string;
    onChange: (val: boolean) => void;
    /** Card-specific settings, shown inside the card while it is on. */
    settings?: React.ReactNode;
}

function CategoryToggleRow({
    icon,
    title,
    description,
    isChecked,
    testId,
    onChange,
    settings,
}: CategoryToggleRowProps) {
    return (
        <div
            className="rounded-2xl border-2 border-(--border-ink) bg-(--bg-card) shadow-cute-sm"
            data-testid={`${testId}-card`}
        >
            <div className="flex items-center justify-between gap-3 p-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-(--border-ink) bg-(--bg-cream) shadow-cute-sm">
                        {icon}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-(--text-ink)">
                            {title}
                        </div>
                        <div className="truncate text-[11px] font-medium text-(--text-muted)">
                            {description}
                        </div>
                    </div>
                </div>
                <SettingsSwitch
                    checked={isChecked}
                    onChange={onChange}
                    label={`Toggle ${title}`}
                    testId={testId}
                />
            </div>
            {settings && (
                <AnimatePresence initial={false}>
                    {isChecked && (
                        <m.div key="card-settings" {...collapse}>
                            <div
                                className="border-t-2 border-(--border-subtle) px-3 pt-3 pb-3.5"
                                data-testid={`${testId}-settings`}
                            >
                                {settings}
                            </div>
                        </m.div>
                    )}
                </AnimatePresence>
            )}
        </div>
    );
}

interface CategoryDef {
    key: keyof NotificationPreferences;
    testId: string;
    title: string;
    description: string;
    icon: React.ReactNode;
    /** Treated as on when the stored value is missing (column not migrated yet). */
    defaultOn?: boolean;
    settings?: React.ReactNode;
}

function buildCategories(notif: NotificationPrefsState): CategoryDef[] {
    return [
        {
            key: "cc_payment_due",
            testId: "toggle-cc-payment-due",
            title: "Card Due",
            description: "Alert before statement due date",
            icon: <CreditCard className="h-4 w-4 shrink-0 text-rose-500" />,
            settings: <CcDueDaysSetting notif={notif} />,
        },
        {
            key: "cc_missing_statement",
            testId: "toggle-cc-missing-statement",
            title: "Card Statement",
            description: "Alert when statement is not yet logged",
            icon: <CreditCard className="h-4 w-4 shrink-0 text-amber-500" />,
        },
        {
            // Bubby nudges are stored as streak_and_logging
            key: "streak_and_logging",
            testId: "toggle-streak-logging",
            title: "Bubby Nudges",
            description: "Nudge when Bubby needs a snack",
            icon: <Flame className="h-4 w-4 shrink-0 text-amber-500" />,
            settings: <CheckinTimeSetting notif={notif} />,
        },
        {
            key: "monthly_balance_updates",
            testId: "toggle-monthly-balances",
            title: "Balances",
            description: "Month-end balance refresh prompt",
            icon: <Landmark className="h-4 w-4 shrink-0 text-blue-500" />,
        },
        {
            key: "partner_shared_spend",
            testId: "toggle-partner-shared-spend",
            title: "Partner Spend",
            description: "Partner spend and split updates",
            icon: <Users className="h-4 w-4 shrink-0 text-purple-500" />,
            settings: <SettlementCapSetting notif={notif} />,
        },
        {
            key: "budget_limit_alerts",
            testId: "toggle-budget-limit-alerts",
            title: "Budget Limits",
            description: "Warn when categories near budget limit",
            icon: <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />,
            settings: <BudgetWarningSetting notif={notif} />,
        },
        {
            key: "recurring_bills_due",
            testId: "toggle-recurring-bills",
            title: "Recurring",
            description: "Remind before recurring items are due",
            icon: (
                <CalendarClock className="h-4 w-4 shrink-0 text-emerald-500" />
            ),
        },
        {
            key: "goal_pacing_alerts",
            testId: "toggle-goal-pacing",
            title: "Goals",
            description: "Goal pacing and achievement alerts",
            icon: <Target className="h-4 w-4 shrink-0 text-emerald-500" />,
        },
        {
            key: "monthly_budget_review",
            testId: "toggle-monthly-budget-review",
            title: "Budget Review",
            description: "Early month budget review prompt",
            icon: <BookOpen className="h-4 w-4 shrink-0 text-indigo-500" />,
        },
        {
            key: "allocation_funding_alerts",
            testId: "toggle-allocation-funding",
            title: "Fund Allocations",
            description: "Nudge after payday to set money aside",
            icon: <PiggyBank className="h-4 w-4 shrink-0 text-emerald-500" />,
            defaultOn: true,
            settings: <FundingTimingSetting notif={notif} />,
        },
    ];
}

export interface NotificationSettingsSectionProps {
    notif: NotificationPrefsState;
}

export function NotificationSettingsSection({
    notif,
}: NotificationSettingsSectionProps) {
    const { prefs, update, errorMessage, clearError, resetToDefaults } = notif;
    const categories = buildCategories(notif);

    return (
        <div className="space-y-4" data-testid="settings-notifications">
            {errorMessage && (
                <Alert variant="danger" onClose={clearError}>
                    {errorMessage}
                </Alert>
            )}

            <PushNotificationRow
                pushEnabled={prefs.push_enabled}
                onToggle={(next) => void update({ push_enabled: next })}
                settings={<QuietHoursSetting notif={notif} />}
            />

            {prefs.push_enabled ? (
                <div className="space-y-2.5">
                    {categories.map((c) => (
                        <CategoryToggleRow
                            key={c.key}
                            icon={c.icon}
                            title={c.title}
                            description={c.description}
                            isChecked={Boolean(
                                prefs[c.key] ?? c.defaultOn ?? false,
                            )}
                            testId={c.testId}
                            settings={c.settings}
                            onChange={(val) => void update({ [c.key]: val })}
                        />
                    ))}
                </div>
            ) : (
                <div className="rounded-2xl border-2 border-dashed border-(--border-subtle) bg-(--bg-card)/50 p-4 text-center">
                    <p className="text-xs font-bold text-(--text-muted)">
                        Push is off.
                    </p>
                </div>
            )}

            <div className="flex justify-center pt-2">
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void resetToDefaults()}
                    data-testid="reset-notification-defaults-btn"
                    leftIcon={
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.5} />
                    }
                >
                    Reset to Defaults
                </Button>
            </div>
        </div>
    );
}
