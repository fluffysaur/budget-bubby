/** Expenses header: "To sort (3)" when there is something to sort. */

import { Inbox } from "lucide-react";
import { useInboxSummary } from "../../hooks/finance/inbox";
import { emitAppEvent } from "../../lib/appEvents";
import { Button } from "../ui/Button";

export function InboxShortcutButton() {
    const { data } = useInboxSummary();
    const count = data?.available ? data.pendingCount : 0;
    if (count === 0) return null;
    return (
        <Button
            variant="butter"
            size="sm"
            className="shrink-0"
            leftIcon={<Inbox className="h-3.5 w-3.5" strokeWidth={2.5} />}
            onClick={() => emitAppEvent("inbox:open", {})}
        >
            {`To sort (${count})`}
        </Button>
    );
}

export default InboxShortcutButton;
