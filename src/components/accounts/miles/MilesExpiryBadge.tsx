import { Hourglass } from "lucide-react";
import type { MilesPool } from "../../../types/finance";
import { getExpiryStatus } from "../../../lib/milesMath";
import { formatShortDate } from "../../../lib/milesFormat";
import { Badge } from "../../ui";

/** Expiry chip, or nothing; staleness is a dot on the logo instead. */
export function MilesExpiryBadge({ pool }: { pool: MilesPool }) {
    const expiry = getExpiryStatus(pool);
    if (expiry.status === "expired") {
        return (
            <Badge
                variant="over"
                size="sm"
                icon={<Hourglass className="h-3 w-3" />}
                className="shrink-0"
            >
                Expired
            </Badge>
        );
    }
    if (expiry.status === "expiring_soon" && pool.next_expiry_date) {
        return (
            <Badge
                variant="near"
                size="sm"
                icon={<Hourglass className="h-3 w-3" />}
                className="shrink-0"
            >
                {formatShortDate(pool.next_expiry_date)}
            </Badge>
        );
    }
    return null;
}
