/**
 * AccountGroupList Component
 * Slim lists in sections: Cash, Investments & CPF, and Other when such
 * accounts exist. Each heading shows its total.
 * Supports:
 * - Compact brokerage-style row view (default) or Card view
 * - $ / % toggle for the 6-month change
 * - Edit mode: reorder within a group and open account settings
 * - Tapping a row opens the Update Balance modal
 */

import { useState, useMemo, type ReactNode } from "react";
import { PiggyBank, Pencil, LayoutGrid, List, Check, Plus } from "lucide-react";
import type { Account, AccountType } from "../../types/finance";
import { m, AnimatePresence } from "motion/react";
import { listItem } from "../../lib/motion";
import { EmptyStateCard, Button, Card } from "../ui";
import { AccountCard } from "./AccountCard";
import { AccountRow } from "./AccountRow";
import { ReorderableAccounts } from "./ReorderableAccounts";
import { SegmentedToggle, ToolbarPill } from "./SegmentedToggle";
import { useAccountChangeMode } from "../../hooks/useAccountChangeMode";
import { getAmountColumn } from "../../lib/accountChange";
import { usePrivacy } from "../../context/PrivacyContext";
import { buildAccountTrends, TREND_MONTHS } from "../../lib/accountTrend";
import { getTodayDateString } from "../../lib/dateUtils";
import type { AccountSnapshot } from "../../types/finance";
import { CurrencyText } from "../ui/CurrencyText";
import { StickerIcon } from "../ui/stickers/StickerIcon";

export interface AccountGroupListProps {
    accounts: Account[];
    snapshots?: AccountSnapshot[];
    onUpdateBalance?: (account: Account) => void;
    onEditAccount?: (account: Account) => void;
    onAddAccount?: () => void;
    /** Saves a new order for the accounts of one type group. */
    onReorderAccounts?: (ids: string[]) => Promise<unknown>;
    className?: string;
}

/** Stored order is per type, so a section's types reorder separately. */
const SECTIONS: { title: string; types: AccountType[] }[] = [
    { title: "Cash", types: ["Cash"] },
    { title: "Investments & CPF", types: ["Investment", "CPF"] },
    { title: "Other", types: ["Other"] },
];

export function AccountGroupList({
    accounts,
    snapshots,
    onUpdateBalance,
    onEditAccount,
    onAddAccount,
    onReorderAccounts,
    className = "",
}: AccountGroupListProps) {
    const [viewMode, setViewMode] = useState<"table" | "cards">("table");
    const [editing, setEditing] = useState(false);
    const [announcement, setAnnouncement] = useState("");
    const { changeMode, setChangeMode } = useAccountChangeMode();
    const { isPrivacyMode } = usePrivacy();

    const trends = useMemo(
        () => buildAccountTrends(snapshots, getTodayDateString()),
        [snapshots],
    );

    const amountColumn = useMemo(
        () => getAmountColumn(accounts, trends, isPrivacyMode),
        [accounts, trends, isPrivacyMode],
    );

    const sections = useMemo(
        () =>
            SECTIONS.map(({ title, types }) => {
                const groups = types
                    .map((type) => ({
                        type,
                        accounts: accounts.filter((a) => a.type === type),
                    }))
                    .filter((g) => g.accounts.length > 0);
                const total =
                    Math.round(
                        groups
                            .flatMap((g) => g.accounts)
                            .reduce((sum, a) => sum + a.balance, 0) * 100,
                    ) / 100;
                return { title, groups, total };
            }).filter((section) => section.groups.length > 0),
        [accounts],
    );

    const renderCard = (account: Account, dragHandle?: ReactNode) => (
        <AccountCard
            account={account}
            trend={trends.get(account.id)}
            changeMode={changeMode}
            editing={editing}
            dragHandle={dragHandle}
            onUpdateBalance={onUpdateBalance}
            onEditAccount={onEditAccount}
        />
    );

    const renderRow = (account: Account, dragHandle?: ReactNode) => (
        <AccountRow
            account={account}
            trend={trends.get(account.id)}
            changeMode={changeMode}
            amountSize={amountColumn.size}
            editing={editing}
            dragHandle={dragHandle}
            onUpdateBalance={onUpdateBalance}
            onEditAccount={onEditAccount}
        />
    );

    const renderSection = (
        groups: { type: AccountType; accounts: Account[] }[],
    ) => {
        const isCards = viewMode === "cards";
        const render = isCards ? renderCard : renderRow;
        const gridClass =
            "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4";
        const rowsClass = "divide-y divide-(--border-subtle)";
        const rowClass = "transition-press active:scale-[0.99]";

        let content: ReactNode;
        if (editing && onReorderAccounts) {
            content = groups.map((group) => (
                <ReorderableAccounts
                    key={group.type}
                    accounts={group.accounts}
                    onReorder={onReorderAccounts}
                    onAnnounce={setAnnouncement}
                    // One column while editing: dragging sorts along one axis
                    className={isCards ? "flex flex-col gap-4" : rowsClass}
                    itemClassName={
                        isCards ? "rounded-[22px]" : "bg-(--bg-card)"
                    }
                >
                    {render}
                </ReorderableAccounts>
            ));
        } else {
            content = (
                <AnimatePresence initial={false}>
                    {groups
                        .flatMap((g) => g.accounts)
                        .map((account) => (
                            <m.div
                                key={account.id}
                                {...listItem}
                                className={isCards ? undefined : rowClass}
                            >
                                {render(account)}
                            </m.div>
                        ))}
                </AnimatePresence>
            );
        }

        if (isCards) {
            return (
                <div
                    className={
                        editing && onReorderAccounts
                            ? "flex flex-col gap-4"
                            : gridClass
                    }
                >
                    {content}
                </div>
            );
        }
        return (
            <Card padding="none" className={`px-3.5 ${rowsClass}`}>
                {content}
            </Card>
        );
    };

    // Empty state if no accounts
    if (accounts.length === 0) {
        return (
            <EmptyStateCard
                illustration={
                    <StickerIcon icon={PiggyBank} className="h-14 w-14" />
                }
                title="No Accounts"
                description="Add an account to start tracking balances."
                action={
                    onAddAccount && (
                        <Button
                            variant="primary"
                            onClick={onAddAccount}
                            leftIcon={
                                <Plus className="h-4 w-4" strokeWidth={2.5} />
                            }
                        >
                            Add Account
                        </Button>
                    )
                }
                className={className}
            />
        );
    }

    return (
        <div
            className={`space-y-5 ${className}`}
            style={
                {
                    // `ch` less the money type's tight letter spacing
                    "--acct-amount-plain": `calc(${amountColumn.ch} * (1ch - 0.025em) + 2px)`,
                    // Balance plus the pencil beside it
                    "--acct-amount": `calc(${amountColumn.ch} * (1ch - 0.025em) + 1.125rem + 2px)`,
                } as React.CSSProperties
            }
        >
            {/* List header: label, change mode, view mode, Edit */}
            <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                    <p className="truncate text-xs font-bold uppercase tracking-wider text-(--text-muted)">
                        Holdings
                    </p>
                    {/* The change period, shown once instead of on every row */}
                    <p
                        aria-hidden="true"
                        className={`truncate text-2xs font-medium text-(--text-faint) transition-opacity ${editing ? "opacity-0" : "opacity-100"}`}
                    >
                        {TREND_MONTHS}m change
                    </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                    {/* Hidden while editing, keeping its width so nothing shifts */}
                    <div
                        aria-hidden={editing || undefined}
                        inert={editing}
                        className={`transition-opacity ${editing ? "opacity-0" : "opacity-100"}`}
                    >
                        <SegmentedToggle
                            label={`${TREND_MONTHS}-month change shown as`}
                            value={changeMode}
                            onChange={setChangeMode}
                            options={[
                                {
                                    value: "amount",
                                    label: "Show change in dollars",
                                    content: "$",
                                },
                                {
                                    value: "percent",
                                    label: "Show change in percent",
                                    content: "%",
                                },
                            ]}
                        />
                    </div>
                    <SegmentedToggle
                        label="View"
                        value={viewMode}
                        onChange={setViewMode}
                        options={[
                            {
                                value: "table",
                                label: "Compact Table View",
                                content: (
                                    <>
                                        <List className="h-3.5 w-3.5" />
                                        <span className="hidden sm:inline">
                                            Compact
                                        </span>
                                    </>
                                ),
                            },
                            {
                                value: "cards",
                                label: "Cards View",
                                content: (
                                    <>
                                        <LayoutGrid className="h-3.5 w-3.5" />
                                        <span className="hidden sm:inline">
                                            Cards
                                        </span>
                                    </>
                                ),
                            },
                        ]}
                    />
                    {(onReorderAccounts || onEditAccount) && (
                        <ToolbarPill
                            active={editing}
                            onClick={() => setEditing((value) => !value)}
                        >
                            {editing ? (
                                <Check className="h-3.5 w-3.5" />
                            ) : (
                                <Pencil className="h-3.5 w-3.5" />
                            )}
                            {editing ? "Done" : "Edit"}
                        </ToolbarPill>
                    )}
                </div>
            </div>

            <p className="sr-only" aria-live="polite">
                {announcement}
            </p>

            {sections.map((section) => (
                <section key={section.title} className="space-y-2">
                    <div className="flex items-baseline justify-between gap-3 px-1">
                        <h2 className="section-title min-w-0 truncate">
                            {section.title}
                        </h2>
                        <span className="shrink-0 text-(--text-ink)">
                            <CurrencyText amount={section.total} size="md" />
                        </span>
                    </div>
                    {renderSection(section.groups)}
                </section>
            ))}
        </div>
    );
}

export default AccountGroupList;
