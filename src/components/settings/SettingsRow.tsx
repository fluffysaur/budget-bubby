/**
 * SettingsGroup and SettingsRow - one soft card of settings split by
 * hairlines: sticker, title, optional hint, and a control on the right.
 */

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../ui/Card";
import { StickerIcon } from "../ui/stickers/StickerIcon";

export function SettingsGroup({ children }: { children: ReactNode }) {
    return (
        <Card padding="none" className="overflow-hidden">
            <div className="divide-y divide-(--border-subtle)">{children}</div>
        </Card>
    );
}

/** A setting's sticker, the same width in every row. */
export function SettingsIcon({ icon }: { icon: LucideIcon }) {
    return (
        <span className="flex w-9 shrink-0 items-center justify-center">
            <StickerIcon icon={icon} />
        </span>
    );
}

export interface SettingsRowProps {
    icon: LucideIcon;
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
    title,
    hint,
    control,
    children,
    testId,
}: SettingsRowProps) {
    return (
        <div className="px-4" data-testid={testId}>
            <div className="flex min-h-15 items-center gap-3 py-2.5">
                <SettingsIcon icon={icon} />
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
