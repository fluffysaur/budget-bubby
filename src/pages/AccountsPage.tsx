/**
 * AccountsPage Component
 * Full page coordinating:
 * - Active perspective (Combined Household vs each member)
 * - Net worth summary card (total of all account balances)
 * - Net Worth progression chart (NetWorthChart)
 * - Grouped account listings with Notion-style table/card view (AccountGroupList)
 * - Quick individual balance update modal (UpdateBalanceModal)
 */

import { useState, useMemo } from "react";
import {
    Wallet,
    TrendingUp,
    CalendarCheck,
    Plus,
    ReceiptText,
    Plane,
} from "lucide-react";
import { m } from "motion/react";
import { getFadeRise } from "../lib/motion";
import { useHousehold } from "../context/HouseholdContext";
import {
    PageHeader,
    Button,
    StatCard,
    SegmentedTabs,
    AccountsContentSkeleton,
    QueryErrorAlert,
} from "../components/ui";
import {
    useAccountsQuery,
    useAccountSnapshotsQuery,
    useReorderAccountsMutation,
} from "../hooks/finance/accounts";
import { useCreditCardStatementsQuery } from "../hooks/finance/cards";
import { useInvalidateFinance } from "../hooks/finance/shared";
import { useCurrentMonth } from "../hooks/useCurrentMonth";
import { formatSGD } from "../lib/currency";
import {
    calculateCardDebt,
    filterStatementsForPerspective,
} from "../lib/financialFormulas";
import { AccountGroupList } from "../components/accounts/AccountGroupList";
import { UpdateBalanceModal } from "../components/accounts/UpdateBalanceModal";
import { AddAccountModal } from "../components/accounts/AddAccountModal";
import { EditAccountModal } from "../components/accounts/EditAccountModal";
import { DeleteAccountModal } from "../components/accounts/DeleteAccountModal";
import { Alert } from "../components/ui/Alert";
import { TruncatedText } from "../components/ui/TruncatedText";
import { useEnsureCpfAccounts } from "../hooks/useEnsureCpfAccounts";
import { unmatchedCpfAccounts } from "../lib/cpfAccounts";
import { NetWorthChart } from "../components/accounts/NetWorthChart";
import { CreditCardTrackerSection } from "../components/accounts/CreditCardTrackerSection";
import { MilesTabSection } from "../components/accounts/miles/MilesTabSection";
import { AccountTypeFilterBar } from "../components/accounts/AccountTypeFilterBar";
import {
    calculateFilteredNetWorth,
    filterAccountsByTypes,
    getAccountFilterLabel,
    includesCardDebt,
    toggleAccountType,
} from "../lib/accountTypeFilter";
import type { Account, AccountType } from "../types/finance";

export interface AccountsPageProps {
    className?: string;
    defaultTab?: "accounts" | "credit_cards" | "miles";
}

export function AccountsPage({
    className = "",
    defaultTab = "accounts",
}: AccountsPageProps) {
    const { perspective, activeMember, members } = useHousehold();
    const { invalidateAccounts } = useInvalidateFinance();
    useEnsureCpfAccounts();

    const [activeTab, setActiveTab] = useState<
        "accounts" | "credit_cards" | "miles"
    >(defaultTab);
    const currentMonth = useCurrentMonth();

    // TanStack Query Cached Data Hooks
    const {
        data: accountsData,
        isLoading: accountsLoading,
        isError: accountsError,
        error: accountsErrorObj,
        refetch: refetchAccounts,
    } = useAccountsQuery(perspective);
    const { data: snapshots } = useAccountSnapshotsQuery(perspective);
    const { data: statementsData } = useCreditCardStatementsQuery();
    const { mutateAsync: reorderAccounts } = useReorderAccountsMutation();

    const accounts = useMemo(() => accountsData || [], [accountsData]);
    const statements = useMemo(
        () =>
            filterStatementsForPerspective(
                statementsData || [],
                perspective,
                activeMember?.id,
            ),
        [statementsData, perspective, activeMember?.id],
    );
    const isLoading = accountsLoading && !accountsData;
    const unmatchedCpf = useMemo(
        () => unmatchedCpfAccounts(accounts),
        [accounts],
    );

    // Modal States
    const [isUpdateModalOpen, setIsUpdateModalOpen] = useState<boolean>(false);
    const [selectedAccount, setSelectedAccount] = useState<Account | null>(
        null,
    );
    const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
    const [accountToEdit, setAccountToEdit] = useState<Account | null>(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
    const [accountToDelete, setAccountToDelete] = useState<Account | null>(
        null,
    );

    // Handlers for individual balance update modal
    const handleOpenUpdateModal = (account: Account) => {
        setSelectedAccount(account);
        setIsUpdateModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsUpdateModalOpen(false);
    };

    const handleBalanceUpdated = async () => {
        invalidateAccounts();
    };

    // Account type filter (empty = All)
    const [typeFilter, setTypeFilter] = useState<AccountType[]>([]);
    const availableTypes = useMemo(
        () => Array.from(new Set(accounts.map((a) => a.type))),
        [accounts],
    );
    // Drop stale selections (e.g. the last Other account was deleted)
    const activeTypes = useMemo(
        () => typeFilter.filter((t) => availableTypes.includes(t)),
        [typeFilter, availableTypes],
    );
    const filterLabel = useMemo(
        () => getAccountFilterLabel(activeTypes),
        [activeTypes],
    );
    const filteredAccounts = useMemo(
        () => filterAccountsByTypes(accounts, activeTypes),
        [accounts, activeTypes],
    );
    const debtApplies = includesCardDebt(activeTypes);

    // Metrics Calculations
    const cardDebt = useMemo(
        () => calculateCardDebt(statements, currentMonth),
        [statements, currentMonth],
    );

    const netWorth = useMemo(
        () => calculateFilteredNetWorth(accounts, activeTypes, cardDebt),
        [accounts, activeTypes, cardDebt],
    );

    const chartStatements = useMemo(
        () => (debtApplies ? statements : []),
        [debtApplies, statements],
    );

    return (
        <div className={`space-y-5 pb-20 md:pb-12 ${className}`}>
            {/* Page Header */}
            <PageHeader title="Accounts" />

            {/* Sub-Tab Navigation Bar */}
            <SegmentedTabs
                tabs={[
                    {
                        id: "accounts",
                        label: "Accounts",
                        icon: <Wallet className="h-4 w-4" />,
                    },
                    {
                        id: "credit_cards",
                        label: "Credit Cards",
                        icon: <ReceiptText className="h-4 w-4" />,
                    },
                    {
                        id: "miles",
                        label: "Miles",
                        icon: <Plane className="h-4 w-4" />,
                    },
                ]}
                activeTab={activeTab}
                onChange={(id) =>
                    setActiveTab(id as "accounts" | "credit_cards" | "miles")
                }
            />

            {/* Embedded Sub-Tab Content with fadeRise animation */}
            <m.div key={activeTab} {...getFadeRise()} className="pt-1">
                {activeTab === "credit_cards" ? (
                    <CreditCardTrackerSection
                        members={members}
                        perspective={perspective}
                        activeMemberId={activeMember?.id}
                    />
                ) : activeTab === "miles" ? (
                    <MilesTabSection
                        members={members}
                        perspective={perspective}
                        activeMemberId={activeMember?.id}
                    />
                ) : (
                    <div className="space-y-5">
                        {accountsError && (
                            <QueryErrorAlert
                                error={accountsErrorObj}
                                onRetry={() => void refetchAccounts()}
                            />
                        )}
                        {unmatchedCpf.length > 0 && (
                            <Alert variant="warning" title="Match CPF">
                                <p>
                                    Set OA, SA or MA so goals can use your CPF
                                    OA.
                                </p>
                                <ul className="mt-2 flex flex-wrap gap-2">
                                    {unmatchedCpf.map((acc) => (
                                        <li key={acc.id} className="min-w-0">
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                className="max-w-full"
                                                onClick={() => {
                                                    setAccountToEdit(acc);
                                                    setIsEditModalOpen(true);
                                                }}
                                            >
                                                <TruncatedText
                                                    text={`${
                                                        members.find(
                                                            (m) =>
                                                                m.id ===
                                                                acc.owner_id,
                                                        )?.display_name ?? ""
                                                    } ${acc.name}`.trim()}
                                                />
                                            </Button>
                                        </li>
                                    ))}
                                </ul>
                            </Alert>
                        )}
                        {/* Action Buttons Row */}
                        <div className="flex items-center justify-end gap-2">
                            <Button
                                variant="secondary"
                                aria-label="Add Account"
                                className="flex-1 sm:flex-initial"
                                leftIcon={
                                    <Plus
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                                onClick={() => setIsAddModalOpen(true)}
                            >
                                Add Account
                            </Button>
                            <Button
                                variant="primary"
                                aria-label="Update Balances"
                                className="flex-1 sm:flex-initial"
                                leftIcon={
                                    <CalendarCheck
                                        className="h-4 w-4"
                                        strokeWidth={2.5}
                                    />
                                }
                                onClick={() => {
                                    setSelectedAccount(null);
                                    setIsUpdateModalOpen(true);
                                }}
                            >
                                Update Balances
                            </Button>
                        </div>
                        {(!accountsError || Boolean(accountsData)) && (
                            <>
                                {/* Shared account type filter */}
                                <AccountTypeFilterBar
                                    selected={activeTypes}
                                    availableTypes={availableTypes}
                                    onToggle={(type) =>
                                        setTypeFilter(
                                            toggleAccountType(
                                                activeTypes,
                                                type,
                                            ),
                                        )
                                    }
                                    onClear={() => setTypeFilter([])}
                                />

                                {/* Net Worth */}
                                <StatCard
                                    title={<TruncatedText text={filterLabel} />}
                                    loading={isLoading}
                                    value={formatSGD(netWorth)}
                                    subtitle={
                                        debtApplies && cardDebt > 0
                                            ? `${formatSGD(cardDebt)} card debt`
                                            : `${filteredAccounts.length} account${filteredAccounts.length === 1 ? "" : "s"}`
                                    }
                                    tooltip={
                                        debtApplies
                                            ? "Account balances minus unpaid card statements."
                                            : "Account balances for the selected types."
                                    }
                                    icon={<TrendingUp className="h-4 w-4" />}
                                    iconBg="bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400"
                                />

                                {/* Loading Indicator */}
                                {isLoading ? (
                                    <AccountsContentSkeleton />
                                ) : (
                                    <>
                                        {/* Net Worth Progression Area Chart */}
                                        <NetWorthChart
                                            accounts={filteredAccounts}
                                            snapshots={snapshots}
                                            statements={chartStatements}
                                            title={filterLabel}
                                            onUpdateBalances={() => {
                                                setSelectedAccount(null);
                                                setIsUpdateModalOpen(true);
                                            }}
                                        />

                                        {/* Grouped Accounts Listing with Table / Card view */}
                                        <AccountGroupList
                                            accounts={filteredAccounts}
                                            snapshots={snapshots}
                                            onUpdateBalance={
                                                handleOpenUpdateModal
                                            }
                                            onEditAccount={(acc) => {
                                                setAccountToEdit(acc);
                                                setIsEditModalOpen(true);
                                            }}
                                            onAddAccount={() =>
                                                setIsAddModalOpen(true)
                                            }
                                            onReorderAccounts={reorderAccounts}
                                        />
                                    </>
                                )}
                            </>
                        )}
                    </div>
                )}
            </m.div>

            {/* Individual & Multi Account Balance Modal */}
            <UpdateBalanceModal
                isOpen={isUpdateModalOpen}
                account={selectedAccount}
                accounts={accounts}
                onClose={handleCloseModal}
                onBalanceUpdated={handleBalanceUpdated}
                onBalancesUpdated={handleBalanceUpdated}
                onOpenAddAccount={() => setIsAddModalOpen(true)}
                onEditAccount={(acc) => {
                    handleCloseModal();
                    setAccountToEdit(acc);
                    setIsEditModalOpen(true);
                }}
            />

            {/* Add Account Modal */}
            <AddAccountModal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                members={members}
                defaultOwnerId={activeMember?.id}
                isInitialSetup={accounts.length === 0}
                onAccountCreated={async () => {
                    invalidateAccounts();
                }}
            />

            {/* Edit Account Modal */}
            <EditAccountModal
                isOpen={isEditModalOpen}
                onClose={() => {
                    setIsEditModalOpen(false);
                    setAccountToEdit(null);
                }}
                account={accountToEdit}
                members={members}
                onAccountUpdated={async () => {
                    invalidateAccounts();
                }}
                onDelete={(acc) => {
                    setIsEditModalOpen(false);
                    setAccountToEdit(null);
                    setAccountToDelete(acc);
                    setIsDeleteModalOpen(true);
                }}
            />

            {/* Delete Account Confirmation Modal */}
            <DeleteAccountModal
                isOpen={isDeleteModalOpen}
                onClose={() => {
                    setIsDeleteModalOpen(false);
                    setAccountToDelete(null);
                }}
                account={accountToDelete}
                onAccountDeleted={async () => {
                    invalidateAccounts();
                }}
            />
        </div>
    );
}

export default AccountsPage;
