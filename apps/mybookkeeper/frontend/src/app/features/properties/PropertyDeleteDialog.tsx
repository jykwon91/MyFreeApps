import { useState } from "react";
import { ConfirmDialog, extractErrorMessage } from "@platform/ui";
import {
  useDeletePropertyMutation,
  useUpdatePropertyMutation,
} from "@mybookkeeper/api-client/store/propertiesApi";
import {
  cantDeletePropertyReason,
  cantDeletePropertyTitle,
  DELETE_PROPERTY_BODY,
} from "@mybookkeeper/api-client/constants/propertyDelete";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { PropertyDeleteRefusal } from "@mybookkeeper/api-client/types/property/property-delete-refusal";
import { propertyDeleteRefusal } from "@mybookkeeper/api-client/utils/propertyDeleteRefusal";
import { useToast } from "@/shared/hooks/useToast";

export interface PropertyDeleteDialogProps {
  /** The property being deleted; null keeps the dialog closed but mounted, so focus can be restored. */
  property: Property | null;
  onClose: () => void;
}

/** Asks before deleting. When the property is on the tax forms, says why it stays and offers to deactivate it. */
export default function PropertyDeleteDialog({ property, onClose }: PropertyDeleteDialogProps) {
  const { showSuccess, showError } = useToast();
  const [deleteProperty, { isLoading: isDeleting }] = useDeletePropertyMutation();
  const [updateProperty, { isLoading: isDeactivating }] = useUpdatePropertyMutation();
  const [refusal, setRefusal] = useState<PropertyDeleteRefusal | null>(null);
  const name = property?.name ?? "";
  const canDeactivate = property?.is_active ?? false;
  const isPending = isDeleting || isDeactivating;

  function close() {
    setRefusal(null);
    onClose();
  }

  /** Escape and a click outside get here too. Mid-request, the answer would land on the next property opened. */
  function cancel() {
    if (!isPending) close();
  }

  function remove() {
    if (!property) return;
    deleteProperty(property.id)
      .unwrap()
      .then(() => {
        close();
        showSuccess("Property deleted");
      })
      .catch((err) => {
        const refused = propertyDeleteRefusal(err);
        if (refused) setRefusal(refused);
        else showError(extractErrorMessage(err));
      });
  }

  function deactivate() {
    if (!property) return;
    updateProperty({ id: property.id, data: { is_active: false } })
      .unwrap()
      .then(() => {
        close();
        showSuccess("Property deactivated");
      })
      .catch((err) => showError(extractErrorMessage(err)));
  }

  function confirm() {
    if (!refusal) remove();
    else if (canDeactivate) deactivate();
    else close();
  }

  return (
    <ConfirmDialog
      open={property !== null}
      title={refusal ? cantDeletePropertyTitle(name) : "Delete property"}
      description={
        refusal
          ? cantDeletePropertyReason(refusal, canDeactivate)
          : `Are you sure you want to delete ${name}? ${DELETE_PROPERTY_BODY}`
      }
      confirmLabel={!refusal ? "Delete" : canDeactivate ? "Deactivate" : "OK"}
      variant={refusal ? "default" : "danger"}
      isLoading={isPending}
      onConfirm={confirm}
      onCancel={cancel}
    />
  );
}
