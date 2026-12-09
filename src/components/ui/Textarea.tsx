import React, { forwardRef, useId } from "react";
import { m, AnimatePresence } from "motion/react";
import { collapse } from "../../lib/motion";
import {
    FIELD_ERROR_TEXT_CLASS,
    FIELD_LABEL_CLASS,
    describedBy,
    fieldClass,
    fieldContainerClass,
    fieldErrorId,
    fieldIdFromLabel,
    type FieldSize,
} from "./fieldStyles";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
    label?: React.ReactNode;
    labelClassName?: string;
    containerClassName?: string;
    error?: string;
    sizeVariant?: FieldSize;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
    (
        {
            label,
            labelClassName = "",
            containerClassName = "",
            error,
            sizeVariant = "md",
            className = "",
            id,
            disabled,
            "aria-describedby": ariaDescribedBy,
            ...props
        },
        ref,
    ) => {
        const textareaId =
            id ||
            (typeof label === "string" ? fieldIdFromLabel(label) : undefined);
        const fallbackId = useId();
        const errorId = error
            ? fieldErrorId(textareaId ?? fallbackId)
            : undefined;

        return (
            <div
                className={fieldContainerClass(
                    containerClassName,
                    Boolean(label),
                )}
            >
                {label && (
                    <label
                        htmlFor={textareaId}
                        className={`${FIELD_LABEL_CLASS} ${labelClassName}`}
                    >
                        {label}
                    </label>
                )}
                <textarea
                    ref={ref}
                    id={textareaId}
                    disabled={disabled}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy(errorId, ariaDescribedBy)}
                    className={`resize-none ${fieldClass(sizeVariant, Boolean(error))} ${className}`}
                    {...props}
                />
                <AnimatePresence initial={false}>
                    {error && (
                        <m.div key="textarea-error" {...collapse}>
                            <p id={errorId} className={FIELD_ERROR_TEXT_CLASS}>
                                {error}
                            </p>
                        </m.div>
                    )}
                </AnimatePresence>
            </div>
        );
    },
);

Textarea.displayName = "Textarea";
export default Textarea;
