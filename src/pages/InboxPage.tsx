/**
 * Compatibility wrapper for deep links to `/inbox` (e.g. push notifications).
 * Inbox triage now lives in the global `InboxSheet` modal/drawer.
 */

import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { emitAppEvent } from "../lib/appEvents";
import { sectionPagePath } from "../lib/sectionPaths";

export function InboxPage() {
    useEffect(() => {
        emitAppEvent("inbox:open", {});
    }, []);
    return <Navigate to={sectionPagePath("spend", "expenses")} replace />;
}

export default InboxPage;
