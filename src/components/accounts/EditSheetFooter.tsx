/** Cancel and Save, with Close and Delete as quiet links under them. */

import { ModalFooter } from "../ui/AnimatedModal";
import { Button } from "../ui/Button";

export function EditSheetFooter({
    saveLabel,
    isSubmitting,
    onCancel,
    closeLabel,
    onCloseItem,
    onDelete,
}: {
    saveLabel: string;
    isSubmitting: boolean;
    onCancel: () => void;
    closeLabel: string;
    /** Closes the account or card (not the sheet). */
    onCloseItem?: () => void;
    onDelete?: () => void;
}) {
    return (
        <ModalFooter className="flex-col items-stretch">
            <div className="grid grid-cols-2 gap-2.5">
                <Button
                    variant="secondary"
                    onClick={onCancel}
                    disabled={isSubmitting}
                >
                    Cancel
                </Button>
                <Button
                    type="submit"
                    variant="primary"
                    isLoading={isSubmitting}
                    disabled={isSubmitting}
                >
                    {saveLabel}
                </Button>
            </div>
            {(onCloseItem || onDelete) && (
                <div className="flex justify-between gap-2.5">
                    {onCloseItem && (
                        <Button
                            variant="ghost"
                            size="sm"
                            className="min-h-11 px-2 text-(--text-ink) underline underline-offset-4"
                            onClick={onCloseItem}
                            disabled={isSubmitting}
                        >
                            {closeLabel}
                        </Button>
                    )}
                    {onDelete && (
                        <Button
                            variant="ghost"
                            size="sm"
                            className="ml-auto min-h-11 px-2 text-(--button-danger-ink) underline underline-offset-4"
                            onClick={onDelete}
                            disabled={isSubmitting}
                        >
                            Delete
                        </Button>
                    )}
                </div>
            )}
        </ModalFooter>
    );
}

export default EditSheetFooter;
