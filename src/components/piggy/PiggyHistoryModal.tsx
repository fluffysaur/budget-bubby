/**
 * Sheet with a piggy bank's coin drop log, with delete for active piggies.
 */

import type {
    HouseholdMember,
    PiggyBank,
    PiggyCoin,
} from "../../types/finance";
import { Coins } from "lucide-react";
import { DetailSheet } from "../ui/DetailSheet";
import { PiggyCoinHistorySection } from "./PiggyCoinHistorySection";

export interface PiggyHistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    piggy: PiggyBank | null;
    coins: readonly PiggyCoin[];
    members: readonly HouseholdMember[];
    canDeleteCoins: boolean;
    onDeleteCoin: (coinId: string) => Promise<void>;
}

export function PiggyHistoryModal({
    isOpen,
    onClose,
    piggy,
    coins,
    members,
    canDeleteCoins,
    onDeleteCoin,
}: PiggyHistoryModalProps) {
    return (
        <DetailSheet
            isOpen={isOpen && Boolean(piggy)}
            onClose={onClose}
            title="Coin History"
            subtitle={piggy?.name}
            icon={<Coins className="h-4 w-4" strokeWidth={2.5} />}
            iconBgColor="bg-(--pastel-butter-light)"
        >
            {piggy && (
                <PiggyCoinHistorySection
                    piggyId={piggy.id}
                    coins={coins}
                    members={members}
                    canDeleteCoins={canDeleteCoins && !piggy.smashed_at}
                    onDeleteCoin={onDeleteCoin}
                />
            )}
        </DetailSheet>
    );
}
