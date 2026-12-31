/**
 * Colours sheet (lazy): the household's Bubbies on this phone's Home sky, with
 * a row to pick My Bubby (saved for both partners) and one for App Theme (this
 * phone only). Every tap applies and saves straight away.
 */

import { useId } from "react";
import { useSgtClock } from "../../hooks/useBubby";
import { useColourPicker } from "../../hooks/useColourPicker";
import { SKY_CLASS, timeBandKey } from "../../lib/bubby/greeting";
import { AnimatedModal, ModalHeader } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { ColourRows } from "./ColourRows";
import { MemberBubby } from "./MemberBubby";

export interface ColoursSheetProps {
    isOpen: boolean;
    onClose: () => void;
}

export function ColoursSheet({ isOpen, onClose }: ColoursSheetProps) {
    const picker = useColourPicker(isOpen);
    const { members, me, partners, clearError } = picker;
    const { minutes } = useSgtClock();
    const titleId = useId();

    const handleClose = () => {
        clearError();
        onClose();
    };

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={handleClose}
            maxWidth="max-w-md"
            className={`${SKY_CLASS[timeBandKey(minutes)]} bg-size-[100%_17rem] bg-no-repeat`}
            ariaLabelledBy={titleId}
            data-testid="colours-sheet"
        >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="pb-9">
                    <ModalHeader
                        id={titleId}
                        title={<span className="sr-only">Colours</span>}
                        onClose={handleClose}
                        className="border-b-0"
                    />
                    <div className="-mt-6 flex h-36 items-end justify-center">
                        {me && (
                            <MemberBubby
                                member={me}
                                members={members}
                                avatarUrl={null}
                                size="lg"
                                className="h-36! w-36!"
                            />
                        )}
                        {partners.map((member) => (
                            <MemberBubby
                                key={member.id}
                                member={member}
                                members={members}
                                avatarUrl={null}
                                size="md"
                                className={me ? "-ml-3" : ""}
                            />
                        ))}
                    </div>
                </div>

                <div className="relative -mt-5 space-y-4 rounded-t-3xl bg-(--bg-card) p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:p-5">
                    <ColourRows picker={picker} />

                    <Button
                        variant="primary"
                        className="w-full"
                        onClick={handleClose}
                    >
                        Done
                    </Button>
                </div>
            </div>
        </AnimatedModal>
    );
}

export default ColoursSheet;
