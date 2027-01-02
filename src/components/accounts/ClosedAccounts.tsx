/** The Closed row under the account lists, and the sheet it opens. */

import { useState } from "react";
import { useReopenAccountMutation } from "../../hooks/finance/accounts";
import { historyNewestFirst } from "../../lib/accountSnapshots";
import { closedAccounts } from "../../lib/closing";
import { formatDisplayDate } from "../../lib/dateUtils";
import type { Account, AccountSnapshot } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { AccountAvatar } from "./AccountAvatar";
import { ClosedDetailSheet } from "./ClosedDetailSheet";
import { ClosedSection } from "./ClosedSection";

export function ClosedAccounts({
    accounts,
    snapshots = [],
}: {
    accounts: Account[];
    snapshots?: AccountSnapshot[];
}) {
    const reopen = useReopenAccountMutation();
    const [openId, setOpenId] = useState<string | null>(null);
    const closed = closedAccounts(accounts);
    const open = closed.find((a) => a.id === openId);

    return (
        <>
            <ClosedSection
                items={closed.map((account) => ({
                    id: account.id,
                    name: account.name,
                    closedOn: account.closed_at,
                    icon: (
                        <AccountAvatar account={account} showStaleDot={false} />
                    ),
                }))}
                onOpen={(id) => {
                    reopen.reset();
                    setOpenId(id);
                }}
            />
            {open && (
                <ClosedDetailSheet
                    name={open.name}
                    closedOn={open.closed_at}
                    rows={historyNewestFirst(snapshots, open.id).map((s) => ({
                        id: s.id,
                        label: formatDisplayDate(s.snapshot_date),
                        value: <CurrencyText amount={s.balance} />,
                    }))}
                    onClose={() => setOpenId(null)}
                    onReopen={() => reopen.mutateAsync(open.id)}
                    isReopening={reopen.isPending}
                    reopenFailed={reopen.isError}
                />
            )}
        </>
    );
}

export default ClosedAccounts;
