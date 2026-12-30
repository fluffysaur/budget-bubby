/**
 * SettingsGroup and SettingsRow - one soft card of settings split by
 * hairlines: pastel icon, title, optional hint, and a control on the right.
 */

import type { ReactNode } from "react";
import { Card } from "../ui/Card";

export function SettingsGroup({ children }: { children: ReactNode }) {
    return (
        <Card padding="none" className="overflow-hidden">
            <div className="divide-y divide-(--border-subtle)">{children}</div>
        </Card>
    );
}

export interface SettingsIconProps {
    /** Pastel wash behind the icon, e.g. "bg-(--wash-food)". */
    wash: string;
    children: ReactNode;
}

export function SettingsIcon({ wash, children }: SettingsIconProps) {
    return (
        <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-(--text-ink) ${wash}`}
        >
            {children}
        </span>
    );
}

export interface SettingsRowProps {
    icon: ReactNode;
    wash: string;
    title: string;
    hint?: ReactNode;
    /** Switch, button or both. */
    control: ReactNode;
    /** Extra settings below the row, inside the same slot of the card. */
    children?: ReactNode;
    testId?: string;
}

export function SettingsRow({
    icon,
    wash,
    title,
    hint,
    control,
    children,
    testId,
}: SettingsRowProps) {
    return (
        <div className="px-4" data-testid={testId}>
            <div className="flex min-h-15 items-center gap-3 py-2.5">
                <SettingsIcon wash={wash}>{icon}</SettingsIcon>
                <div className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-(--text-ink)">
                        {title}
                    </span>
                    {hint && (
                        <p className="text-xs font-medium text-(--text-muted)">
                            {hint}
                        </p>
                    )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {control}
                </div>
            </div>
            {children}
        </div>
    );
}
