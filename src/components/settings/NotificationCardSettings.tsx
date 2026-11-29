/**
 * Per-card notification settings, shown inside a category card while its
 * switch is on: card due days, check-in time, settlement cap, budget
 * warning %, payday + funding nudge, and quiet hours under the push row.
 */

import {
    getCcDueReminderDays,
    DEFAULT_CHECKIN_TIME,
    DEFAULT_QUIET_HOURS_START,
    DEFAULT_QUIET_HOURS_END,
} from "../../lib/notificationScheduler";
import {
    DEFAULT_FUNDING_NUDGE_OFFSET_DAYS,
    DEFAULT_PAYDAY_DAY,
} from "../../lib/reminders/rules";
import type { NotificationPrefsState } from "../../hooks/useNotificationPrefs";
import { Input } from "../ui/Input";
import { CurrencyInput } from "../ui/CurrencyInput";
import { FilterChip } from "../ui/FilterChip";
import { Select, type SelectOption } from "../ui/dropdown";

type TimeKey = "checkin_time" | "quiet_hours_start" | "quiet_hours_end";

/** CC due reminder chips: days before due (0 = due day). */
const CC_DUE_DAY_OPTIONS: { day: number; label: string }[] = [
    { day: 7, label: "7d" },
    { day: 3, label: "3d" },
    { day: 1, label: "1d" },
    { day: 0, label: "Due" },
];

/** Payday picker: day of month, clamped to month end when the nudge runs. */
const PAYDAY_OPTIONS: SelectOption[] = Array.from({ length: 31 }, (_, i) => ({
    value: String(i + 1),
    label: String(i + 1),
}));

/** Days after payday before the funding nudge. */
const FUNDING_OFFSET_OPTIONS: SelectOption[] = Array.from(
    { length: 15 },
    (_, i) => ({
        value: String(i),
        label: i === 0 ? "On payday" : `${i}d after`,
    }),
);

const LABEL_CLASS = "mb-1 block text-[11px] font-black text-(--text-ink)";

interface CardSettingsProps {
    notif: NotificationPrefsState;
}

function updateTime(
    notif: NotificationPrefsState,
    key: TimeKey,
    value: string,
): void {
    if (/^\d{2}:\d{2}$/.test(value)) void notif.update({ [key]: value });
}

interface TimeFieldProps {
    id: string;
    label: string;
    value: string;
    testId: string;
    onChange: (val: string) => void;
}

function TimeField({ id, label, value, testId, onChange }: TimeFieldProps) {
    return (
        <div className="min-w-0">
            <label htmlFor={id} className={LABEL_CLASS}>
                {label}
            </label>
            <Input
                id={id}
                sizeVariant="sm"
                type="time"
                value={value}
                data-testid={testId}
                onChange={(e) => onChange(e.target.value)}
                className="font-mono-num font-bold"
            />
        </div>
    );
}

/** Card Due: which days before the due date to remind. */
export function CcDueDaysSetting({ notif }: CardSettingsProps) {
    const { prefs, update } = notif;
    const ccDueDays = getCcDueReminderDays(prefs);

    const handleToggle = (day: number) => {
        const next = ccDueDays.includes(day)
            ? ccDueDays.filter((d) => d !== day)
            : [...ccDueDays, day].sort((a, b) => b - a);
        // Keep the legacy lead time in sync for the previously deployed frontend
        const legacyLeadDays = Math.max(
            1,
            Math.min(14, next.length ? Math.max(...next) : 1),
        );
        void update({
            cc_due_reminder_days: next,
            cc_due_days_before: legacyLeadDays,
        });
    };

    return (
        <div>
            <div id="cc-due-days-label" className={LABEL_CLASS}>
                Remind Me
            </div>
            <div
                role="group"
                aria-labelledby="cc-due-days-label"
                className="flex flex-wrap gap-2"
            >
                {CC_DUE_DAY_OPTIONS.map(({ day, label }) => (
                    <FilterChip
                        key={day}
                        selected={ccDueDays.includes(day)}
                        data-testid={`chip-cc-due-${day}`}
                        onClick={() => handleToggle(day)}
                        className="h-10 min-w-14"
                    >
                        {label}
                    </FilterChip>
                ))}
            </div>
        </div>
    );
}

/** Bubby Nudges: time of day to nudge. */
export function CheckinTimeSetting({ notif }: CardSettingsProps) {
    return (
        <div className="max-w-48">
            <TimeField
                id="checkin-time-input"
                label="Nudge At"
                value={notif.prefs.checkin_time || DEFAULT_CHECKIN_TIME}
                testId="input-checkin-time"
                onChange={(val) => updateTime(notif, "checkin_time", val)}
            />
        </div>
    );
}

/** Partner Spend: settle-up threshold. */
export function SettlementCapSetting({ notif }: CardSettingsProps) {
    const {
        settlementThresholdDraft,
        setSettlementThresholdDraft,
        commitSettlementThreshold,
    } = notif;
    return (
        <div>
            <label htmlFor="settlement-threshold-input" className={LABEL_CLASS}>
                Settlement Cap
            </label>
            <div className="w-32">
                <CurrencyInput
                    id="settlement-threshold-input"
                    sizeVariant="sm"
                    currencySymbol="SGD"
                    min={50}
                    step={50}
                    placeholder=""
                    value={settlementThresholdDraft}
                    data-testid="input-settlement-threshold"
                    onChange={(e) =>
                        setSettlementThresholdDraft(e.target.value)
                    }
                    onBlur={commitSettlementThreshold}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            commitSettlementThreshold();
                        }
                    }}
                />
            </div>
        </div>
    );
}

/** Budget Limits: warn at this % of a category cap. */
export function BudgetWarningSetting({ notif }: CardSettingsProps) {
    const {
        budgetWarningDraft,
        setBudgetWarningDraft,
        commitBudgetWarningPct,
    } = notif;
    return (
        <div>
            <label htmlFor="budget-warning-pct-input" className={LABEL_CLASS}>
                Warn At
            </label>
            <div className="flex items-center gap-1.5">
                <div className="w-20 shrink-0">
                    <Input
                        id="budget-warning-pct-input"
                        sizeVariant="sm"
                        type="number"
                        min={50}
                        max={99}
                        value={budgetWarningDraft}
                        data-testid="input-budget-warning-pct"
                        onChange={(e) => setBudgetWarningDraft(e.target.value)}
                        onBlur={commitBudgetWarningPct}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();
                                commitBudgetWarningPct();
                            }
                        }}
                    />
                </div>
                <span className="text-[11px] font-bold text-(--text-muted)">
                    % of cap
                </span>
            </div>
        </div>
    );
}

/** Fund Allocations: payday and days after it before the nudge. */
export function FundingTimingSetting({ notif }: CardSettingsProps) {
    const { prefs, update } = notif;
    return (
        <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
                <label htmlFor="payday-day-input" className={LABEL_CLASS}>
                    Payday
                </label>
                <Select
                    id="payday-day-input"
                    sizeVariant="sm"
                    options={PAYDAY_OPTIONS}
                    value={String(prefs.payday_day ?? DEFAULT_PAYDAY_DAY)}
                    data-testid="input-payday-day"
                    onValueChange={(val) =>
                        void update({ payday_day: Number(val) })
                    }
                />
            </div>
            <div className="min-w-0">
                <label htmlFor="funding-offset-input" className={LABEL_CLASS}>
                    Nudge
                </label>
                <Select
                    id="funding-offset-input"
                    sizeVariant="sm"
                    options={FUNDING_OFFSET_OPTIONS}
                    value={String(
                        prefs.funding_nudge_offset_days ??
                            DEFAULT_FUNDING_NUDGE_OFFSET_DAYS,
                    )}
                    data-testid="input-funding-offset"
                    onValueChange={(val) =>
                        void update({ funding_nudge_offset_days: Number(val) })
                    }
                />
            </div>
        </div>
    );
}

/** Push row: no pushes between these times. */
export function QuietHoursSetting({ notif }: CardSettingsProps) {
    const { prefs } = notif;
    return (
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
            <TimeField
                id="quiet-start-input"
                label="Quiet From"
                value={prefs.quiet_hours_start || DEFAULT_QUIET_HOURS_START}
                testId="input-quiet-start"
                onChange={(val) => updateTime(notif, "quiet_hours_start", val)}
            />
            <TimeField
                id="quiet-end-input"
                label="Quiet Until"
                value={prefs.quiet_hours_end || DEFAULT_QUIET_HOURS_END}
                testId="input-quiet-end"
                onChange={(val) => updateTime(notif, "quiet_hours_end", val)}
            />
        </div>
    );
}
