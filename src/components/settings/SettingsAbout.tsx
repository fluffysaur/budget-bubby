/**
 * SettingsAbout - compact footer: What's New, Privacy, Terms and the app version.
 */

import { Sparkles } from "lucide-react";
import { MetaRule } from "../ui/MetaList";
import { emitAppEvent } from "../../lib/appEvents";
import { APP_VERSION, GIT_SHA, formatAppVersion } from "../../lib/appVersion";

const LINK_CLASS =
    "inline-flex min-h-11 items-center gap-1 underline decoration-(--pastel-lilac) decoration-2 underline-offset-2 hover:text-(--text-ink)";

export function SettingsAbout() {
    return (
        <footer className="mt-4 flex flex-col items-center gap-0.5">
            <nav
                aria-label="Legal"
                data-testid="settings-legal-links"
                className="flex items-center justify-center gap-2 text-xs font-semibold text-(--text-muted)"
            >
                <button
                    type="button"
                    onClick={() => emitAppEvent("whats-new:open", {})}
                    data-testid="settings-whats-new-btn"
                    className={`${LINK_CLASS} cursor-pointer`}
                >
                    <Sparkles
                        className="h-3.5 w-3.5"
                        strokeWidth={2.5}
                        aria-hidden="true"
                    />
                    What's New
                </button>
                <MetaRule />
                <a href="/privacy" className={LINK_CLASS}>
                    Privacy
                </a>
                <MetaRule />
                <a href="/terms" className={LINK_CLASS}>
                    Terms
                </a>
            </nav>
            <div
                data-testid="app-version-label"
                className="text-center text-[11px] font-medium font-mono text-(--text-faint)"
            >
                {formatAppVersion(APP_VERSION, GIT_SHA)}
            </div>
        </footer>
    );
}
