import { useDeletePropertyMutation, useUpdatePropertyMutation } from "@mybookkeeper/api-client/store/propertiesApi";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { PropertyDeleteRefusal } from "@mybookkeeper/api-client/types/property/property-delete-refusal";
import { propertyDeleteRefusal } from "@mybookkeeper/api-client/utils/propertyDeleteRefusal";
import { useToast } from "@platform/mobile";
import { PROPERTY_MESSAGES } from "../../constants/properties";
import { deleteFailureCopy, saveFailureCopy } from "../../lib/writeFailureCopy";
import { useWrite } from "../../lib/useWrite";
import { WRITE_RESULT } from "../../constants/writeResults";

const SAVE_COPY = saveFailureCopy("property", "properties", false);
const DELETE_COPY = deleteFailureCopy("property");

/** The quick changes on a property's own screen: turn it on or off, or delete it. */
export function usePropertyActions(property: Property, onDeleted: () => void) {
  const { showToast } = useToast();
  const [updateProperty] = useUpdatePropertyMutation();
  const [deleteProperty] = useDeletePropertyMutation();
  const toggle = useWrite();
  const removal = useWrite();

  async function toggleActive(): Promise<void> {
    const nextActive = !property.is_active;
    const result = await toggle.run(() => updateProperty({ id: property.id, data: { is_active: nextActive } }).unwrap());
    if (result === WRITE_RESULT.done) showToast(nextActive ? PROPERTY_MESSAGES.activated : PROPERTY_MESSAGES.deactivated);
  }

  /** Resolves with the server's reason when the property is on the tax forms and stays, for the screen to offer deactivating. */
  async function remove(): Promise<PropertyDeleteRefusal | null> {
    let refusal: PropertyDeleteRefusal | null = null;
    const result = await removal.run(
      () =>
        deleteProperty(property.id)
          .unwrap()
          .catch((error: unknown) => {
            refusal = propertyDeleteRefusal(error);
            throw error;
          }),
      { staysLocked: true },
    );
    if (refusal) {
      removal.clearFailure();
      return refusal;
    }
    if (result !== WRITE_RESULT.done && result !== WRITE_RESULT.gone) return null;
    onDeleted();
    showToast(result === WRITE_RESULT.done ? PROPERTY_MESSAGES.deleted : PROPERTY_MESSAGES.alreadyDeleted);
    return null;
  }

  const failure = toggle.failure ? SAVE_COPY[toggle.failure] : removal.failure && removal.failure !== WRITE_RESULT.gone ? DELETE_COPY[removal.failure] : null;
  return { toggleActive, remove, isToggling: toggle.isBusy, isDeleting: removal.isBusy, failure };
}
