/**
 * The one notification on Home, under Left to Spend: the most urgent of the
 * list behind the bell, with a link to the rest. Once it is dealt with the
 * next takes its place, and with none left the slot closes.
 */

import { ChevronRight } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useNotifications } from "../../hooks/useNotifications";
import { emitAppEvent } from "../../lib/appEvents";
import { collapse, fade } from "../../lib/motion";
import { openNotification } from "../../lib/openNotification";
import { Card } from "../ui/Card";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { NotificationRow } from "./NotificationRow";

export interface HomeNotificationProps {
    onOpenPath?: (path: string) => void;
    /** The page already shows why it couldn't load. */
    hideError?: boolean;
}

export function HomeNotification({
    onOpenPath,
    hideError = false,
}: HomeNotificationProps) {
    const { notifications, error: loadError, retry } = useNotifications();
    const error = hideError ? null : loadError;
    const [first, ...rest] = notifications;

    return (
        <AnimatePresence initial={false}>
            {(first || error) && (
                <m.section
                    key="home-notification"
                    aria-label="Notifications"
                    data-testid="home-notification"
                    {...collapse}
                >
                    <div className="space-y-2 pt-4">
                        {Boolean(error) && (
                            <QueryErrorAlert
                                title="Notifications didn't load"
                                error={error}
                                onRetry={retry}
                            />
                        )}
                        {first && (
                            <Card padding="none">
                                <AnimatePresence mode="wait" initial={false}>
                                    <m.div key={first.id} {...fade}>
                                        <NotificationRow
                                            notification={first}
                                            onAct={({ action }) =>
                                                openNotification(
                                                    action,
                                                    onOpenPath,
                                                )
                                            }
                                        />
                                    </m.div>
                                </AnimatePresence>
                            </Card>
                        )}
                    </div>
                    {rest.length > 0 && (
                        <button
                            type="button"
                            onClick={() =>
                                emitAppEvent("notifications:open", {})
                            }
                            className="inline-flex min-h-11 cursor-pointer items-center gap-1 px-1 text-xs font-semibold text-(--text-muted) transition-colors hover:text-(--text-ink)"
                        >
                            {rest.length} more{" "}
                            {rest.length === 1
                                ? "notification"
                                : "notifications"}
                            <ChevronRight
                                aria-hidden="true"
                                className="h-3.5 w-3.5 shrink-0"
                                strokeWidth={2.5}
                            />
                        </button>
                    )}
                </m.section>
            )}
        </AnimatePresence>
    );
}

export default HomeNotification;
