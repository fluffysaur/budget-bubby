/**
 * DetailSheet: on-demand detail for a page. A bottom sheet on phones and a
 * right-hand drawer on desktop, with the standard header and scrolling body.
 * Its content mounts when the sheet opens, so closed sheets cost nothing.
 */

import type { ReactNode, RefObject } from "react";
import {
    AnimatedModal,
    ModalBody,
    ModalFooter,
    ModalHeader,
} from "./AnimatedModal";
import { TruncatedText } from "./TruncatedText";

export interface DetailSheetProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    subtitle?: ReactNode;
    icon?: ReactNode;
    iconBgColor?: string;
    initialFocusRef?: RefObject<HTMLElement | null>;
    bodyClassName?: string;
    /** Pinned actions under the scrolling body. */
    footer?: ReactNode;
    children: ReactNode;
    "data-testid"?: string;
}

export function DetailSheet({
    isOpen,
    onClose,
    title,
    subtitle,
    icon,
    iconBgColor,
    initialFocusRef,
    bodyClassName = "",
    footer,
    children,
    "data-testid": dataTestId,
}: DetailSheetProps) {
    return (
        <AnimatedModal
            isOpen={isOpen}
            onClose={onClose}
            variant="side-sheet"
            isDrawerOnMobile
            // Edits here apply straight away, so there is nothing to discard
            isDirty={false}
            ariaLabel={title}
            initialFocusRef={initialFocusRef}
            data-testid={dataTestId}
        >
            <ModalHeader
                title={title}
                subtitle={subtitle}
                icon={icon}
                iconBgColor={iconBgColor}
                onClose={onClose}
                closeAriaLabel={`Close ${title}`}
            />
            <ModalBody className={bodyClassName}>{children}</ModalBody>
            {footer && <ModalFooter>{footer}</ModalFooter>}
        </AnimatedModal>
    );
}

/** Label and value rows split by hairlines. */
export function DetailRows({
    rows,
}: {
    rows: {
        /** Key for rows whose labels can repeat; defaults to the label. */
        id?: string;
        label: string;
        icon?: ReactNode;
        value: ReactNode;
    }[];
}) {
    return (
        <dl className="divide-y divide-(--border-subtle)">
            {rows.map(({ id, label, icon, value }) => (
                <div
                    key={id ?? label}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm"
                >
                    {icon && (
                        <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center text-base"
                            aria-hidden="true"
                        >
                            {icon}
                        </span>
                    )}
                    <dt className="min-w-0 flex-1 text-(--text-muted)">
                        <TruncatedText text={label} />
                    </dt>
                    <dd className="shrink-0 font-bold text-(--text-ink)">
                        {value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export default DetailSheet;
