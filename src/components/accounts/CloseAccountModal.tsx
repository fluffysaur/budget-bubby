/**
 * CloseAccountModal: closes an account without losing its history, asking
 * where any money left in it went. Waits for the save, since it moves money,
 * and keeps the choice if the save fails.
 */

import { useState, type ReactNode } from "react";
import { Wallet } from "lucide-react";
import { useHousehold } from "../../context/HouseholdContext";
import {
    useAccountsQuery,
    useCloseAccountMutation,
} from "../../hooks/finance/accounts";
import { ACCOUNT_TYPE_ORDER } from "../../lib/accountTypeFilter";
import { CLOSE_ACCOUNT_ERRORS, moveTargets } from "../../lib/closing";
import { feedback } from "../../lib/delight/feedback";
import type { Account } from "../../types/finance";
import { Alert } from "../ui/Alert";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { CurrencyText } from "../ui/CurrencyText";
import { QueryErrorAlert } from "../ui/QueryErrorAlert";
import { StickerIcon } from "../ui/stickers/StickerIcon";
import { TruncatedText } from "../ui/TruncatedText";
import { AccountAvatar } from "./AccountAvatar";
import { ClosingTicket } from "./ClosingTicket";

/** The choice for money that was spent, or is already in another balance. */
const NOWHERE = "";

const EMPTY_ACCOUNTS: Account[] = [];

export interface CloseAccountModalProps {
    /** Null closes the sheet. */
    account: Account | null;
    onClose: () => void;
}

export function CloseAccountModal({
    account,
    onClose,
}: CloseAccountModalProps) {
    if (!account) return null;
    return (
        <CloseAccountSheet
            key={account.id}
            account={account}
            onClose={onClose}
        />
    );
}

function CloseAccountSheet({
    account,
    onClose,
}: {
    account: Account;
    onClose: () => void;
}) {
    // Money can move to any of the household's accounts, whoever is viewing
    const { data, isPending, error, refetch } = useAccountsQuery("household");
    const accounts = data ?? EMPTY_ACCOUNTS;
    const closeAccount = useCloseAccountMutation();
    const [choice, setChoice] = useState<string | null>(null);

    const { members } = useHousehold();
    // Cash first and CPF last: money mostly moves to an everyday account
    const targets = moveTargets(accounts, account).sort(
        (a, b) =>
            ACCOUNT_TYPE_ORDER.indexOf(a.type) -
                ACCOUNT_TYPE_ORDER.indexOf(b.type) ||
            Number(b.owner_id === account.owner_id) -
                Number(a.owner_id === account.owner_id),
    );
    // Both members can have a "CPF OA": say whose it is
    const nameOf = (target: Account) => {
        const owner = members.find((m) => m.id === target.owner_id);
        return owner &&
            targets.some((t) => t.id !== target.id && t.name === target.name)
            ? `${target.name} (${owner.display_name})`
            : target.name;
    };
    const hasMoney = account.balance !== 0;
    const isOwing = account.balance < 0;
    // Nothing is picked at first: a guess could count the money twice
    const selected =
        choice === NOWHERE || targets.some((t) => t.id === choice)
            ? choice
            : null;
    const moveTo = hasMoney && selected !== NOWHERE ? selected : null;
    const needsChoice = hasMoney && (!data || selected === null);

    const message = closeAccount.error?.message;
    const knownError = Object.values<string>(CLOSE_ACCOUNT_ERRORS).find(
        (text) => text === message,
    );

    const handleClose = async () => {
        if (needsChoice) return;
        try {
            await closeAccount.mutateAsync({ id: account.id, moveTo });
            feedback.routine("save");
            onClose();
        } catch {
            // Shown above the list; the choice stays
        }
    };

    return (
        <AnimatedModal
            isOpen
            onClose={onClose}
            isDirty={false}
            ariaLabel="Close Account?"
        >
            <ModalHeader title="Close Account?" onClose={onClose} />
            <ModalBody>
                {closeAccount.isError && (
                    <Alert variant="danger" title="Couldn't close it">
                        Nothing changed. {knownError ?? "Try again."}
                    </Alert>
                )}
                <ClosingTicket
                    icon={
                        <AccountAvatar account={account} showStaleDot={false} />
                    }
                    name={account.name}
                    detail={<CurrencyText amount={account.balance} />}
                />
                {hasMoney && !data && !isPending && (
                    <QueryErrorAlert
                        error={error}
                        onRetry={() => void refetch()}
                    />
                )}
                {hasMoney && data && (
                    <fieldset
                        className="min-w-0"
                        disabled={closeAccount.isPending}
                    >
                        <legend className="mb-2 text-sm font-semibold text-(--text-ink)">
                            {isOwing
                                ? "Which account covered it?"
                                : "Where did the money go?"}
                        </legend>
                        <div className="divide-y divide-(--border-subtle) overflow-hidden rounded-2xl border border-(--border-subtle)">
                            <Choice
                                checked={selected === NOWHERE}
                                onSelect={() => setChoice(NOWHERE)}
                                icon={
                                    <StickerIcon
                                        icon={Wallet}
                                        className="h-7 w-7"
                                    />
                                }
                                name={
                                    isOwing
                                        ? "Paid or already updated"
                                        : "Spent or already updated"
                                }
                            />
                            {targets.map((target) => (
                                <Choice
                                    key={target.id}
                                    checked={selected === target.id}
                                    onSelect={() => setChoice(target.id)}
                                    icon={
                                        <AccountAvatar
                                            account={target}
                                            showStaleDot={false}
                                        />
                                    }
                                    name={nameOf(target)}
                                    detail={
                                        <>
                                            <CurrencyText
                                                amount={target.balance}
                                            />
                                            {selected === target.id && (
                                                <span className="font-bold text-(--text-ink)">
                                                    {" ➜ "}
                                                    <CurrencyText
                                                        amount={
                                                            Math.round(
                                                                (target.balance +
                                                                    account.balance) *
                                                                    100,
                                                            ) / 100
                                                        }
                                                    />
                                                </span>
                                            )}
                                        </>
                                    }
                                />
                            ))}
                        </div>
                    </fieldset>
                )}
            </ModalBody>
            <ModalFooter className="grid grid-cols-2">
                <Button
                    variant="secondary"
                    onClick={onClose}
                    disabled={closeAccount.isPending}
                >
                    Cancel
                </Button>
                <Button
                    data-feel="press"
                    onClick={() => void handleClose()}
                    isLoading={closeAccount.isPending}
                    disabled={needsChoice}
                >
                    {closeAccount.isError ? "Try Again" : "Close"}
                </Button>
            </ModalFooter>
        </AnimatedModal>
    );
}

function Choice({
    checked,
    onSelect,
    icon,
    name,
    detail,
}: {
    checked: boolean;
    onSelect: () => void;
    icon: ReactNode;
    name: string;
    detail?: ReactNode;
}) {
    return (
        <label
            className={`flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-(--selected) ${checked ? "bg-(--selected-light)" : ""}`}
        >
            <input
                type="radio"
                name="close-move-to"
                checked={checked}
                onChange={onSelect}
                className="sr-only"
            />
            <span className="flex w-7 shrink-0 justify-center">{icon}</span>
            <span className="min-w-0 flex-1">
                <TruncatedText
                    text={name}
                    clickThrough
                    className="text-sm font-semibold text-(--text-ink)"
                />
                {detail && (
                    <span className="block text-xs text-(--text-muted)">
                        {detail}
                    </span>
                )}
            </span>
            <span
                aria-hidden="true"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-(--text-ink)"
            >
                {checked && (
                    <span className="h-2.5 w-2.5 rounded-full bg-(--text-ink)" />
                )}
            </span>
        </label>
    );
}

export default CloseAccountModal;
