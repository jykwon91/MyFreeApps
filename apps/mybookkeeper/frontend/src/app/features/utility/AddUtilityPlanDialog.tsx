import { useState } from "react";
import { FormField, showError, showSuccess } from "@platform/ui";
import { applyDraftToForm } from "@mybookkeeper/api-client/utils/utilityPlanDraft";
import { toUtilityPlanFields } from "@mybookkeeper/api-client/utils/utilityPlanForm";
import { useGetPropertiesQuery } from "@mybookkeeper/api-client/store/propertiesApi";
import { useCreateUtilityPlanMutation } from "@mybookkeeper/api-client/store/utilityPlansApi";
import type { UtilityPlanDraft } from "@mybookkeeper/api-client/types/utility/utility-plan-draft";
import { NUMBER_INPUT_DECIMAL_SEPARATOR } from "@platform/ui/constants/number-input-decimal-separator";
import FormDialogShell from "@/shared/components/ui/FormDialogShell";
import UtilityPlanDocumentReader from "./UtilityPlanDocumentReader";
import UtilityPlanDraftNotices from "./UtilityPlanDraftNotices";
import UtilityPlanFormActions from "./UtilityPlanFormActions";
import UtilityPlanFormFields from "./UtilityPlanFormFields";
import { UTILITY_PLAN_INPUT_CLASS } from "./utility-plan-input-class";
import { useUtilityPlanForm } from "./useUtilityPlanForm";
import { useUtilityPlanFormCheck } from "./useUtilityPlanFormCheck";

export interface AddUtilityPlanDialogProps {
  onClose: () => void;
}

/** Modal dialog for recording a utility plan against a property. */
export default function AddUtilityPlanDialog({ onClose }: AddUtilityPlanDialogProps) {
  const { data: properties = [] } = useGetPropertiesQuery();
  const [createPlan, { isLoading }] = useCreateUtilityPlanMutation();
  const { values, setField, replaceValues } = useUtilityPlanForm();
  const [propertyId, setPropertyId] = useState("");
  const [draft, setDraft] = useState<UtilityPlanDraft | null>(null);
  const { problems, passes } = useUtilityPlanFormCheck(values);

  function handleRead(read: UtilityPlanDraft) {
    setDraft(read);
    replaceValues((previous) => applyDraftToForm(previous, read, NUMBER_INPUT_DECIMAL_SEPARATOR));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const isValid = passes();
    if (!propertyId) {
      showError("Pick a property.");
      return;
    }
    if (!isValid) return;

    try {
      await createPlan({
        property_id: propertyId,
        ...toUtilityPlanFields(values, NUMBER_INPUT_DECIMAL_SEPARATOR),
        // Recorded only when the form was actually seeded from a document, so
        // the saved plan points back at what it was read from.
        ...(draft ? { source_document_id: draft.source_document_id } : {}),
      }).unwrap();
      showSuccess("Utility plan added.");
      onClose();
    } catch {
      showError("Couldn't save the plan. Please try again.");
    }
  }

  return (
    <FormDialogShell
      title="Add utility plan"
      testId="add-utility-plan-dialog"
      onClose={onClose}
      width="wide"
    >
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
        <UtilityPlanDocumentReader onRead={handleRead} />
        {draft && <UtilityPlanDraftNotices draft={draft} />}

        <FormField label="Property" required>
          {(field) => (
            <select
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              className={UTILITY_PLAN_INPUT_CLASS}
              required
              data-testid="utility-plan-property-select"
              {...field}
            >
              <option value="">Select a property…</option>
              {properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.name}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <UtilityPlanFormFields values={values} setField={setField} problems={problems} />

        <UtilityPlanFormActions
          isSaving={isLoading}
          saveLabel="Save plan"
          onCancel={onClose}
        />
      </form>
    </FormDialogShell>
  );
}
