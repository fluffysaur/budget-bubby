/**
 * SettingsIndexList - the four settings groups as rows (icon, title, live
 * status word, chevron). On desktop it is the left pane and marks the group
 * shown on the right.
 */

import { Link } from "react-router-dom";
import {
    Bell,
    ChevronRight,
    SlidersHorizontal,
    Smartphone,
    Sparkles,
    type LucideIcon,
} from "lucide-react";
import {
    SETTINGS_SECTIONS,
    settingsPath,
    type SettingsSection,
} from "../../lib/settingsRoutes";
import { isLiveStatus } from "../../lib/settingsStatus";
import { Badge } from "../ui/Badge";
import { SettingsGroup, SettingsIcon } from "./SettingsRow";

const SECTION_ICONS: Record<SettingsSection, LucideIcon> = {
    general: SlidersHorizontal,
    notifications: Bell,
    ai: Sparkles,
    "auto-capture": Smartphone,
};

function StatusLabel({ id, status }: { id: SettingsSection; status: string }) {
    const testId = `settings-status-${id}`;
    if (isLiveStatus(status) || status === "Blocked") {
        return (
            <Badge
                data-testid={testId}
                variant={status === "Blocked" ? "near" : "ok"}
                size="sm"
                className="shrink-0"
            >
                {status}
            </Badge>
        );
    }
    return (
        <span
            data-testid={testId}
            className="shrink-0 text-xs font-medium text-(--text-muted)"
        >
            {status}
        </span>
    );
}

export interface SettingsIndexListProps {
    statuses: Record<SettingsSection, string>;
    /** The group shown in the detail pane (desktop); highlights its row. */
    activeSection?: SettingsSection | null;
}

export function SettingsIndexList({
    statuses,
    activeSection = null,
}: SettingsIndexListProps) {
    return (
        <nav aria-label="Settings groups">
            <SettingsGroup>
                {SETTINGS_SECTIONS.map(({ id, title }) => {
                    const isActive = activeSection === id;
                    return (
                        <Link
                            key={id}
                            to={settingsPath(id)}
                            state={{ fromIndex: true }}
                            replace={activeSection !== null}
                            data-testid={`settings-row-${id}`}
                            aria-current={isActive ? "page" : undefined}
                            className={`flex min-h-15 items-center gap-3 px-4 py-2.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--peony) ${
                                isActive
                                    ? "bg-(--pastel-lilac-light)"
                                    : "hover:bg-(--bg-cream) active:bg-(--bg-cream)"
                            }`}
                        >
                            <SettingsIcon icon={SECTION_ICONS[id]} />
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-(--text-ink)">
                                {title}
                            </span>
                            <StatusLabel id={id} status={statuses[id]} />
                            <ChevronRight
                                className="h-4 w-4 shrink-0 text-(--text-muted)"
                                strokeWidth={2.5}
                                aria-hidden="true"
                            />
                        </Link>
                    );
                })}
            </SettingsGroup>
        </nav>
    );
}
