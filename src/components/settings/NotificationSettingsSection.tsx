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
import { SwitchButton } from "../ui/Switch";
import { SettingsGroup, SettingsRow } from "./SettingsRow";

interface CategoryToggleRowProps {
    icon: React.ReactNode;
    /** Pastel wash behind the icon. */
    wash: string;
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
    wash,
    title,
    description,
    isChecked,
    testId,
    onChange,
    settings,
}: CategoryToggleRowProps) {
    return (
        <SettingsRow
            icon={icon}
            wash={wash}
            title={title}
            hint={description}
            testId={`${testId}-card`}
            control={
                <SwitchButton
                    checked={isChecked}
                    onChange={onChange}
                    label={`Toggle ${title}`}
                    testId={testId}
                />
            }
        >
            {settings && (
                <AnimatePresence initial={false}>
                    {isChecked && (
                        <m.div key="card-settings" {...collapse}>
                            <div
                                className="pb-4 pl-12"
                                data-testid={`${testId}-settings`}
                            >
                                {settings}
                            </div>
                        </m.div>
                    )}
                </AnimatePresence>
            )}
        </SettingsRow>
    );
}

interface CategoryDef {
    key: keyof NotificationPreferences;
    testId: string;
    title: string;
    description: string;
    icon: React.ReactNode;
    /** Pastel wash behind the icon. */
    wash: string;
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
            icon: <CreditCard className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-bills)",
            settings: <CcDueDaysSetting notif={notif} />,
        },
        {
            key: "cc_missing_statement",
            testId: "toggle-cc-missing-statement",
            title: "Card Statement",
            description: "Alert when statement is not yet logged",
            icon: <CreditCard className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-food)",
        },
        {
            // Bubby nudges are stored as streak_and_logging
            key: "streak_and_logging",
            testId: "toggle-streak-logging",
            title: "Bubby Nudges",
            description: "Nudge when Bubby needs a snack",
            icon: <Flame className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-food)",
            settings: <CheckinTimeSetting notif={notif} />,
        },
        {
            key: "monthly_balance_updates",
            testId: "toggle-monthly-balances",
            title: "Balances",
            description: "Month-end balance refresh prompt",
            icon: <Landmark className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-transport)",
        },
        {
            key: "partner_shared_spend",
            testId: "toggle-partner-shared-spend",
            title: "Partner Spend",
            description: "Partner spend and split updates",
            icon: <Users className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-fun)",
            settings: <SettlementCapSetting notif={notif} />,
        },
        {
            key: "budget_limit_alerts",
            testId: "toggle-budget-limit-alerts",
            title: "Budget Limits",
            description: "Warn when categories near budget limit",
            icon: <AlertTriangle className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-bills)",
            settings: <BudgetWarningSetting notif={notif} />,
        },
        {
            key: "recurring_bills_due",
            testId: "toggle-recurring-bills",
            title: "Recurring",
            description: "Remind before recurring items are due",
            icon: <CalendarClock className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-groceries)",
        },
        {
            key: "goal_pacing_alerts",
            testId: "toggle-goal-pacing",
            title: "Goals",
            description: "Goal pacing and achievement alerts",
            icon: <Target className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-groceries)",
        },
        {
            key: "monthly_budget_review",
            testId: "toggle-monthly-budget-review",
            title: "Budget Review",
            description: "Early month budget review prompt",
            icon: <BookOpen className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-transport)",
        },
        {
            key: "allocation_funding_alerts",
            testId: "toggle-allocation-funding",
            title: "Set aside",
            description: "Nudge after payday to set money aside",
            icon: <PiggyBank className="h-4 w-4" strokeWidth={2.5} />,
            wash: "bg-(--wash-groceries)",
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
                <SettingsGroup>
                    {categories.map((c) => (
                        <CategoryToggleRow
                            key={c.key}
                            icon={c.icon}
                            wash={c.wash}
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
                </SettingsGroup>
            ) : (
                <p className="py-4 text-center text-sm font-medium text-(--text-muted)">
                    Push is off.
                </p>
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
