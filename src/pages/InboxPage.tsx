/**
 * Compatibility wrapper for deep links to `/inbox` (e.g. push notifications).
 * Inbox triage now lives in the global `InboxSheet` modal/drawer.
 */

import { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { emitAppEvent } from "../lib/appEvents";

export function InboxPage() {
    useEffect(() => {
        emitAppEvent("inbox:open", {});
    }, []);
    return <Navigate to="/spend?tab=expenses" replace />;
}

export default InboxPage;
