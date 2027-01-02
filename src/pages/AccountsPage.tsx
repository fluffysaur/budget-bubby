/**
 * AccountsPage Component
 * Full page coordinating:
 * - Active perspective (Combined Household vs each member)
 * - Net worth header (NetWorthHeader); tapping it opens NetWorthSheet
 * - Slim account lists by section, with a card view (AccountGroupList)
 * - Quick individual balance update modal (UpdateBalanceModal)
 * - Accounts, Credit Cards and Miles, synced with the URL (/accounts/miles)
 * - Phones have no tabs or title: the app header names the page
 */

import { useState, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { m } from "motion/react";
import { getFadeRise } from "../lib/motion";
import { useHousehold } from "../context/HouseholdContext";
import {
    PageHeader,
    Button,
    SegmentedTabs,
    AccountsContentSkeleton,
    QueryErrorAlert,
} from "../components/ui";
import {
    useAccountsQuery,
    useAccountSnapshotsQuery,
    useClosingSupportQuery,
    useReorderAccountsMutation,
} from "../hooks/finance/accounts";
import { useCreditCardStatementsQuery } from "../hooks/finance/cards";
import { useInvalidateFinance } from "../hooks/finance/shared";
import { useCurrentMonth } from "../hooks/useCurrentMonth";
import { usePhoneLayout } from "../hooks/usePhoneLayout";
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
import { isAccountClosed, openAccounts } from "../lib/closing";
import { CloseAccountModal } from "../components/accounts/CloseAccountModal";
import { ClosedAccounts } from "../components/accounts/ClosedAccounts";
import { unmatchedCpfAccounts } from "../lib/cpfAccounts";
import { NetWorthHeader } from "../components/accounts/NetWorthHeader";
import { NetWorthSheet } from "../components/accounts/NetWorthSheet";
import { useNetWorthSummary } from "../hooks/useNetWorthSummary";
import { CreditCardTrackerSection } from "../components/accounts/CreditCardTrackerSection";
import { MilesTabSection } from "../components/accounts/miles/MilesTabSection";
import { ACCOUNTS_PAGES } from "../lib/sectionNav";
import { resolveSection, sectionPagePath } from "../lib/sectionPaths";
import type { Account } from "../types/finance";

export interface AccountsPageProps {
    className?: string;
}

export function AccountsPage({ className = "" }: AccountsPageProps) {
    const { perspective, activeMember, members } = useHousehold();
    const { invalidateAccounts } = useInvalidateFinance();
    useEnsureCpfAccounts();

    const { pathname } = useLocation();
    const navigate = useNavigate();
    const isPhone = usePhoneLayout();
    const activePage =
        ACCOUNTS_PAGES.find((p) => p.id === resolveSection(pathname)?.page) ??
        ACCOUNTS_PAGES[0];
    const activeTab = activePage.id;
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
    const {
        data: statementsData,
        isError: statementsError,
        error: statementsErrorObj,
        refetch: refetchStatements,
    } = useCreditCardStatementsQuery();
    const netWorthSummary = useNetWorthSummary();
    const canClose = useClosingSupportQuery().data === true;
    const { mutateAsync: reorderAccounts } = useReorderAccountsMutation();

    // Net worth needs closed accounts for its history; lists and pickers don't
    const accounts = useMemo(() => accountsData || [], [accountsData]);
    const activeAccounts = useMemo(() => openAccounts(accounts), [accounts]);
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
        () => unmatchedCpfAccounts(activeAccounts),
        [activeAccounts],
    );

    // Modal States
    const [isNetWorthOpen, setIsNetWorthOpen] = useState<boolean>(false);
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

    const [accountToClose, setAccountToClose] = useState<Account | null>(null);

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

    const cardDebt = useMemo(
        () => calculateCardDebt(statements, currentMonth),
        [statements, currentMonth],
    );

    const handleOpenBulkUpdate = () => {
        setSelectedAccount(null);
        setIsUpdateModalOpen(true);
    };

    return (
        <div className={`space-y-5 pb-20 md:pb-12 ${className}`}>
            {/* Phones take the page name and back link from the app header */}
            {!isPhone && <PageHeader title="Accounts" />}

            {/* Sub-Tab Navigation Bar */}
            {!isPhone && (
                <SegmentedTabs
                    tabs={ACCOUNTS_PAGES.map((tab) => {
                        const Icon = tab.icon;
                        return {
                            id: tab.id,
                            label: tab.label,
                            icon: <Icon className="h-4 w-4" />,
                        };
                    })}
                    activeTab={activeTab}
                    onChange={(id) =>
                        navigate(sectionPagePath("accounts", id), {
                            replace: true,
                        })
                    }
                />
            )}

            {/* Embedded Sub-Tab Content with fadeRise animation */}
            <m.div
                key={activeTab}
                {...getFadeRise()}
                className={isPhone ? undefined : "pt-1"}
            >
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
                        {/* Net worth needs statements for the card debt */}
                        {!accountsError && statementsError && !statementsData && (
                            <QueryErrorAlert
                                error={statementsErrorObj}
                                onRetry={() => void refetchStatements()}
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
                        <NetWorthHeader
                            summary={netWorthSummary}
                            onOpen={() => setIsNetWorthOpen(true)}
                        />
                        <div className="flex items-center justify-end gap-2">
                            <Button
                                variant="secondary"
                                className="px-4 md:px-5"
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
                                className="px-4 md:px-5"
                                onClick={handleOpenBulkUpdate}
                            >
                                Update Balances
                            </Button>
                        </div>
                        {(!accountsError || Boolean(accountsData)) &&
                            (isLoading ? (
                                <AccountsContentSkeleton />
                            ) : (
                                <AccountGroupList
                                    accounts={activeAccounts}
                                    snapshots={snapshots}
                                    onUpdateBalance={handleOpenUpdateModal}
                                    onEditAccount={(acc) => {
                                        setAccountToEdit(acc);
                                        setIsEditModalOpen(true);
                                    }}
                                    onAddAccount={() => setIsAddModalOpen(true)}
                                    onReorderAccounts={reorderAccounts}
                                />
                            ))}
                        {canClose && (
                            <ClosedAccounts
                                accounts={accounts}
                                snapshots={snapshots}
                            />
                        )}
                    </div>
                )}
            </m.div>

            <NetWorthSheet
                isOpen={isNetWorthOpen && activeTab === ACCOUNTS_PAGES[0].id}
                onClose={() => setIsNetWorthOpen(false)}
                accounts={accounts}
                snapshots={snapshots}
                statements={statements}
                cardDebt={cardDebt}
                onUpdateBalances={handleOpenBulkUpdate}
            />

            {/* Individual & Multi Account Balance Modal */}
            <UpdateBalanceModal
                isOpen={isUpdateModalOpen}
                account={selectedAccount}
                accounts={activeAccounts}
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
                onCloseAccount={
                    canClose &&
                    accountToEdit &&
                    !isAccountClosed(accountToEdit)
                        ? (acc) => {
                              setIsEditModalOpen(false);
                              setAccountToEdit(null);
                              setAccountToClose(acc);
                          }
                        : undefined
                }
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
                onCloseInstead={
                    canClose
                        ? (acc) => {
                              setIsDeleteModalOpen(false);
                              setAccountToDelete(null);
                              setAccountToClose(acc);
                          }
                        : undefined
                }
            />

            <CloseAccountModal
                account={accountToClose}
                onClose={() => setAccountToClose(null)}
            />
        </div>
    );
}

export default AccountsPage;
