import { NUMBER_INPUT_DECIMAL_SEPARATOR } from "@platform/ui/constants/number-input-decimal-separator";
import { useState } from "react";
import { Button, FormField, LoadingButton, showError, showSuccess } from "@platform/ui";
import { applyDraftToForm } from "@mybookkeeper/api-client/utils/insurancePolicyDraft";
import { EMPTY_POLICY_FORM, toPolicyPayload } from "@mybookkeeper/api-client/utils/insurancePolicyForm";
import { useCreateInsurancePolicyMutation } from "@mybookkeeper/api-client/store/insurancePoliciesApi";
import { useGetPropertiesQuery } from "@mybookkeeper/api-client/store/propertiesApi";
import type { InsurancePolicyDraft } from "@mybookkeeper/api-client/types/insurance/insurance-policy-draft";
import type { InsurancePolicyFormValues } from "@mybookkeeper/api-client/types/insurance/insurance-policy-form-values";
import FormDialogShell from "@/shared/components/ui/FormDialogShell";
import InsurancePolicyDocumentReader from "./InsurancePolicyDocumentReader";
import InsurancePolicyDraftNotices from "./InsurancePolicyDraftNotices";
import InsurancePolicyFormFields from "./InsurancePolicyFormFields";
import { INSURANCE_POLICY_INPUT_CLASS } from "./insurance-policy-input-class";
import { useInsurancePolicyFormCheck } from "./useInsurancePolicyFormCheck";

export interface AddInsurancePolicyDialogProps {
  onClose: () => void;
}

/**
 * Modal dialog for recording an insurance policy against a property.
 */
export default function AddInsurancePolicyDialog({
  onClose,
}: AddInsurancePolicyDialogProps) {
  const { data: properties = [] } = useGetPropertiesQuery();
  const [createPolicy, { isLoading }] = useCreateInsurancePolicyMutation();
  const [values, setValues] = useState<InsurancePolicyFormValues>(EMPTY_POLICY_FORM);
  const [propertyId, setPropertyId] = useState("");
  const [draft, setDraft] = useState<InsurancePolicyDraft | null>(null);
  const { problems, passes } = useInsurancePolicyFormCheck(values);

  function handleChange<K extends keyof InsurancePolicyFormValues>(
    field: K,
    value: InsurancePolicyFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function handleRead(read: InsurancePolicyDraft) {
    setDraft(read);
    setValues((current) => applyDraftToForm(current, read, NUMBER_INPUT_DECIMAL_SEPARATOR));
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
      await createPolicy({
        property_id: propertyId,
        ...toPolicyPayload(values, NUMBER_INPUT_DECIMAL_SEPARATOR),
        // Recorded only when the form was actually seeded from a document, so
        // the saved policy points back at what it was read from.
        ...(draft ? { source_document_id: draft.source_document_id } : {}),
      }).unwrap();
      showSuccess("Insurance policy added.");
      onClose();
    } catch {
      showError("Couldn't save the policy. Please try again.");
    }
  }

  return (
    <FormDialogShell
      title="Add insurance policy"
      testId="add-insurance-policy-dialog"
      onClose={onClose}
      width="wide"
    >
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
        <InsurancePolicyDocumentReader onRead={handleRead} />
        {draft && <InsurancePolicyDraftNotices draft={draft} />}

        <FormField label="Property" required>
          {(field) => (
            <select
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              className={INSURANCE_POLICY_INPUT_CLASS}
              required
              data-testid="insurance-policy-property-select"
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

        <InsurancePolicyFormFields
          values={values}
          onChange={handleChange}
          problems={problems}
        />

        <div className="flex gap-3 pt-2 justify-end">
          <Button type="button" variant="secondary" size="md" onClick={onClose}>
            Cancel
          </Button>
          <LoadingButton
            type="submit"
            variant="primary"
            size="md"
            isLoading={isLoading}
            loadingText="Saving..."
            data-testid="insurance-policy-save-button"
          >
            Save policy
          </LoadingButton>
        </div>
      </form>
    </FormDialogShell>
  );
}
