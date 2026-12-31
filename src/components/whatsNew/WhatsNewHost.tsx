/**
 * Decides how an update is announced, once per device, and owns the What's New
 * page. Mounted in the signed-in app shell only.
 * - 0.15.0: the full-screen welcome, before Home shows
 * - a major release (`presents`): a sheet of presents
 * - anything else: Bubby stands on the bottom menu of Home until tapped
 * Brand-new people get the Welcome Guide and nothing on top of it.
 */

import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { RELEASE_NOTES } from "../../data/releaseNotes";
import { useBubby } from "../../hooks/useBubby";
import { onAppEvent } from "../../lib/appEvents";
import { setBubbyAway, useBubbyAway } from "../../lib/bubby/away";
import {
    WELCOME_VERSION,
    compareVersions,
    getReleaseShow,
    getSeenMarker,
    getUnseenReleaseNotes,
    readLastSeenVersion,
    writeLastSeenVersion,
} from "../../lib/releaseNotes";
import { PresentsSheet } from "./PresentsSheet";
import { UpdateNudge } from "./UpdateNudge";

const BigWelcome = lazy(() => import("./BigWelcome"));
const WhatsNewHistory = lazy(() =>
    import("./WhatsNewHistory").then((mod) => ({
        default: mod.WhatsNewHistory,
    })),
);

/** Pause after Home shows, so the app settles first. */
const SHOW_DELAY_MS = 1200;
/** How often to re-check while another modal is open. */
const RETRY_MS = 2000;
const WELCOME_NOTE = RELEASE_NOTES.find((n) => n.version === WELCOME_VERSION);

function isAnotherModalOpen(): boolean {
    return document.querySelector('[aria-modal="true"]') !== null;
}

/** Never moves the marker backwards, e.g. after a rollback. */
function markSeen(): void {
    const marker = getSeenMarker(RELEASE_NOTES);
    const lastSeen = readLastSeenVersion();
    if (!lastSeen || compareVersions(marker, lastSeen) > 0) {
        writeLastSeenVersion(marker);
    }
}

export interface WhatsNewHostProps {
    /** True while the Welcome Guide owns the screen. */
    blocked?: boolean;
}

export function WhatsNewHost({ blocked = false }: WhatsNewHostProps) {
    const { pathname } = useLocation();
    const isHome = pathname === "/" || pathname === "/dashboard";
    const { isMemberLoading } = useBubby();
    // Starting out behind the Welcome Guide means a brand-new person
    const [show, setShow] = useState(() =>
        blocked
            ? null
            : getReleaseShow(
                  getUnseenReleaseNotes(RELEASE_NOTES, readLastSeenVersion()),
              ),
    );
    const kind = show?.kind;
    const [welcome, setWelcome] = useState<"unused" | "open" | "closed">(
        kind === "welcome" ? "open" : "unused",
    );
    const [presents, setPresents] = useState<"waiting" | "open" | "closed">(
        "waiting",
    );
    const [isNudgeOpen, setIsNudgeOpen] = useState(false);
    const [history, setHistory] = useState<"unused" | "open" | "closed">(
        "unused",
    );
    // One store for both, so Bubby leaves the greeting as the nudge appears
    const isNudgeShown = useBubbyAway();

    useEffect(() => {
        if (!kind) markSeen();
    }, [kind]);

    useEffect(() => {
        if (kind !== "presents" || presents !== "waiting" || blocked) return;
        let timer: ReturnType<typeof setTimeout>;
        const tryOpen = () => {
            if (isAnotherModalOpen()) {
                timer = setTimeout(tryOpen, RETRY_MS);
                return;
            }
            setPresents("open");
        };
        timer = setTimeout(tryOpen, SHOW_DELAY_MS);
        return () => clearTimeout(timer);
    }, [kind, presents, blocked]);

    // Back on Home, Bubby comes back too until the news is opened or closed
    const canNudge =
        kind === "nudge" && isHome && !blocked && !isMemberLoading;
    useEffect(() => {
        if (!canNudge) return;
        const timer = setTimeout(() => setBubbyAway(true), SHOW_DELAY_MS);
        return () => {
            clearTimeout(timer);
            setBubbyAway(false);
        };
    }, [canNudge]);

    const openHistory = useCallback(() => setHistory("open"), []);
    const replayWelcome = () => {
        setHistory("closed");
        setWelcome("open");
    };
    useEffect(() => onAppEvent("whats-new:open", openHistory), [openHistory]);

    const finish = () => {
        markSeen();
        setShow(null);
        setIsNudgeOpen(false);
    };
    // Stays mounted, so the sheet can slide away
    const closePresents = () => {
        markSeen();
        setPresents("closed");
    };
    const closeWelcome = () => {
        // Replaying it leaves a waiting update alone
        if (kind === "welcome") finish();
        setWelcome("closed");
    };
    // Opened and then left through a link or the menu: that was it
    if (isNudgeOpen && !isHome) {
        setIsNudgeOpen(false);
        setShow(null);
    }

    return (
        <>
            {welcome !== "unused" && WELCOME_NOTE && (
                <Suspense
                    fallback={
                        <div className="fixed inset-0 z-50 bg-(--bg-canvas)" />
                    }
                >
                    <BigWelcome
                        isOpen={welcome === "open"}
                        onClose={closeWelcome}
                        note={WELCOME_NOTE}
                        onSeeAll={() => {
                            closeWelcome();
                            openHistory();
                        }}
                    />
                </Suspense>
            )}

            {show?.kind === "presents" && (
                <PresentsSheet
                    isOpen={presents === "open"}
                    onClose={closePresents}
                    note={show.note}
                    onSeeAll={() => {
                        closePresents();
                        openHistory();
                    }}
                />
            )}

            {show?.kind === "nudge" && isNudgeShown && (
                <UpdateNudge
                    notes={show.notes}
                    isOpen={isNudgeOpen}
                    onOpen={() => {
                        markSeen();
                        setIsNudgeOpen(true);
                    }}
                    onClose={finish}
                    onSeeAll={openHistory}
                />
            )}

            {history !== "unused" && (
                <Suspense fallback={null}>
                    <WhatsNewHistory
                        isOpen={history === "open"}
                        onClose={() => setHistory("closed")}
                        onReplay={replayWelcome}
                    />
                </Suspense>
            )}
        </>
    );
}

export default WhatsNewHost;
