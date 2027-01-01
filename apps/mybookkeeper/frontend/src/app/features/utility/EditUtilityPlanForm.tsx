import {
  toUtilityPlanFields,
  toUtilityPlanFormValues,
} from "@mybookkeeper/api-client/utils/utilityPlanForm";
import { NUMBER_INPUT_DECIMAL_SEPARATOR } from "@platform/ui/constants/number-input-decimal-separator";
import { showError, showSuccess } from "@platform/ui";
import { useUpdateUtilityPlanMutation } from "@mybookkeeper/api-client/store/utilityPlansApi";
import type { UtilityPlanDetail } from "@mybookkeeper/api-client/types/utility/utility-plan-detail";
import UtilityPlanFormActions from "./UtilityPlanFormActions";
import UtilityPlanFormFields from "./UtilityPlanFormFields";
import { useUtilityPlanForm } from "./useUtilityPlanForm";
import { useUtilityPlanFormCheck } from "./useUtilityPlanFormCheck";

export interface EditUtilityPlanFormProps {
  plan: UtilityPlanDetail;
  onSaved: () => void;
  onCancel: () => void;
}

/**
 * The edit dialog's body, mounted only once its plan has loaded.
 *
 * Split from the dialog so the form's initial state can be seeded straight
 * from ``plan`` — the fields are then owned by the operator, and a background
 * refetch cannot overwrite what they have typed.
 */
export default function EditUtilityPlanForm({
  plan,
  onSaved,
  onCancel,
}: EditUtilityPlanFormProps) {
  const [updatePlan, { isLoading }] = useUpdateUtilityPlanMutation();
  const { values, setField } = useUtilityPlanForm(toUtilityPlanFormValues(plan, NUMBER_INPUT_DECIMAL_SEPARATOR));
  const { problems, passes } = useUtilityPlanFormCheck(values);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passes()) return;

    try {
      await updatePlan({ planId: plan.id, data: toUtilityPlanFields(values, NUMBER_INPUT_DECIMAL_SEPARATOR) }).unwrap();
      showSuccess("Utility plan updated.");
      onSaved();
    } catch {
      showError("Couldn't save the changes. Please try again.");
    }
  }

  return (
    <form noValidate onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
      {/* The property is fixed for the life of the plan, so it reads as
          context rather than as a field the operator can change. */}
      <p className="text-sm text-muted-foreground" data-testid="edit-utility-plan-property">
        {plan.property_name ?? "Unknown property"}
      </p>

      <UtilityPlanFormFields values={values} setField={setField} problems={problems} />

      <UtilityPlanFormActions
        isSaving={isLoading}
        saveLabel="Save changes"
        onCancel={onCancel}
      />
    </form>
  );
}
