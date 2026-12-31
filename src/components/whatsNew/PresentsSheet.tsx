/** A major release after 0.15: its presents in a small sheet over the page. */

import { useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { ReleaseNote } from "../../lib/releaseNotes";
import { AnimatedModal, ModalBody, ModalHeader } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";
import { MyBubby } from "./MyBubby";
import { PresentsGrid } from "./PresentsGrid";

export interface PresentsSheetProps {
    isOpen: boolean;
    onClose: () => void;
    note: ReleaseNote;
    onSeeAll: () => void;
}

export function PresentsSheet({
    isOpen,
    onClose,
    note,
    onSeeAll,
}: PresentsSheetProps) {
    const navigate = useNavigate();
    const titleId = useId();
    const [opened, setOpened] = useState<number[]>([]);
    const items = note.items.slice(0, note.presents);
    const allOpen = opened.length >= items.length;

    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            maxWidth="max-w-md"
            ariaLabelledBy={titleId}
            data-testid="presents-sheet"
        >
            <ModalHeader
                id={titleId}
                title="What's New"
                subtitle={
                    allOpen
                        ? "All done. Enjoy!"
                        : opened.length > 0
                          ? "Keep going!"
                          : items.length > 1
                            ? "I brought you presents"
                            : "I brought you a present"
                }
                icon={<MyBubby size="sm" className="h-11! w-11! shrink-0" />}
                iconBgColor=""
                onClose={onClose}
                className="border-b-0"
            />
            <ModalBody className="pt-1">
                <PresentsGrid
                    surface="sheet"
                    items={items}
                    opened={opened}
                    onOpen={(index) => setOpened((prev) => [...prev, index])}
                    onNavigate={(to) => {
                        onClose();
                        navigate(to);
                    }}
                />
                <div className="flex flex-col items-center gap-1">
                    <Button
                        variant={allOpen ? "primary" : "secondary"}
                        size="lg"
                        className="w-full"
                        onClick={onClose}
                    >
                        Got it
                    </Button>
                    <Button variant="ghost" size="sm" onClick={onSeeAll}>
                        See all changes
                    </Button>
                </div>
            </ModalBody>
        </AnimatedModal>
    );
}
