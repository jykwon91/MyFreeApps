import { useId, useState } from "react";
import { useUpdatePropertyMutation } from "@mybookkeeper/api-client/store/propertiesApi";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { PropertyForm } from "@mybookkeeper/api-client/types/property/PropertyForm";
import type { PropertyClassification } from "@mybookkeeper/api-client/types/property/PropertyClassification";
import { CLASSIFICATION_OPTIONS } from "@/shared/lib/property-labels";
import { useToast } from "@/shared/hooks/useToast";
import { extractErrorMessage } from "@platform/ui";
import { Button, FormField, LoadingButton } from "@platform/ui";
import Select from "@/shared/components/ui/Select";
import { TilePicker } from "@platform/ui";
import { fromProperty, toAddress, addressComplete } from "@mybookkeeper/api-client/utils/propertyForm";
import { cleanPurchasePrice } from "@mybookkeeper/api-client/utils/purchasePrice";
import { RENTED_SINCE_MESSAGES } from "@mybookkeeper/api-client/constants/rentedSince";
import {
  depreciationInputChanges,
  landValueProblem,
  placedInServiceProblem,
  showsDepreciationInputs,
} from "@mybookkeeper/api-client/utils/depreciationInputs";
import { localToday } from "@platform/core/utils/localToday";
import { NUMBER_INPUT_DECIMAL_SEPARATOR } from "@platform/ui/constants/number-input-decimal-separator";
import AddressInputs from "./AddressInputs";
import DepreciationFields from "./DepreciationFields";

export interface PropertyEditCardProps {
  property: Property;
  onDone: () => void;
}

export default function PropertyEditCard({ property, onDone }: PropertyEditCardProps) {
  const [form, setForm] = useState<PropertyForm>(() => fromProperty(property));
  const [purchasePrice, setPurchasePrice] = useState(property.purchase_price ?? "");
  const priceErrorId = useId();
  const [rentedSince, setRentedSince] = useState(property.rented_since ?? "");
  const rentedSinceHelpId = useId();
  const [landValue, setLandValue] = useState(property.land_value ?? "");
  const [placedInService, setPlacedInService] = useState(property.date_placed_in_service ?? "");
  const [updateProperty, { isLoading }] = useUpdatePropertyMutation();
  const { showSuccess, showError } = useToast();

  function setField(field: keyof PropertyForm, value: string | null) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function setClassification(value: PropertyClassification) {
    setForm((prev) => ({
      ...prev,
      classification: value,
      type: value === "investment" ? (prev.type ?? "short_term") : null,
    }));
  }

  const cleanedPrice = cleanPurchasePrice(purchasePrice, NUMBER_INPUT_DECIMAL_SEPARATOR);
  const priceBlank = purchasePrice.trim() === "";
  const priceRemoved = priceBlank && property.purchase_price != null;
  const priceInvalid = priceRemoved || (!priceBlank && cleanedPrice === null);
  const rentedSinceRemoved = rentedSince === "" && property.rented_since != null;
  const today = localToday();
  const isRental = showsDepreciationInputs(form.classification);
  const landValueError = isRental
    ? landValueProblem(landValue, cleanedPrice ?? property.purchase_price ?? null, property.land_value, NUMBER_INPUT_DECIMAL_SEPARATOR)
    : undefined;
  const placedInServiceError = isRental
    ? placedInServiceProblem(placedInService || null, property.date_placed_in_service, today)
    : undefined;
  const depreciationInvalid = landValueError !== undefined || placedInServiceError !== undefined;
  const canSave = !!(form.name && addressComplete(form)) && !priceInvalid && !rentedSinceRemoved && !depreciationInvalid;

  function handleSave() {
    updateProperty({
      id: property.id,
      data: {
        name: form.name,
        address: toAddress(form),
        classification: form.classification,
        ...(form.type ? { type: form.type } : {}),
        ...(cleanedPrice ? { purchase_price: cleanedPrice } : {}),
        ...(rentedSince ? { rented_since: rentedSince } : {}),
        ...(isRental
          ? depreciationInputChanges(landValue, placedInService || null, property, NUMBER_INPUT_DECIMAL_SEPARATOR)
          : {}),
      },
    })
      .unwrap()
      .then(() => {
        showSuccess("Property updated");
        onDone();
      })
      .catch((err) => showError(extractErrorMessage(err)));
  }

  return (
    <div className="border rounded-lg p-4 space-y-4 bg-muted/10">
      <FormField label="Property name">
        {(field) => (
          <input
            value={form.name}
            onChange={(e) => setField("name", e.target.value)}
            className="w-full border rounded-md px-3 py-2 text-sm"
            {...field}
          />
        )}
      </FormField>
      <AddressInputs form={form} onChange={setField} />
      <FormField label="Classification" group>
        <TilePicker
          ariaLabel="Classification"
          options={CLASSIFICATION_OPTIONS}
          value={form.classification}
          onChange={(v) => setClassification(v as PropertyClassification)}
          columns={2}
        />
      </FormField>
      {form.classification === "investment" && (
        <FormField label="Rental type">
          {(field) => (
            <Select
              value={form.type ?? "short_term"}
              onChange={(e) => setField("type", e.target.value)}
              {...field}
            >
              <option value="short_term">Short-Term Rental</option>
              <option value="long_term">Long-Term Rental</option>
            </Select>
          )}
        </FormField>
      )}
      <FormField label="Purchase price">
        {(field) => (
          <>
            <input
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value)}
              inputMode="decimal"
              placeholder="e.g. 250000"
              aria-invalid={priceInvalid}
              aria-describedby={priceInvalid ? priceErrorId : undefined}
              className="w-full border rounded-md px-3 py-2 text-sm"
              {...field}
            />
            {priceInvalid && (
              <p id={priceErrorId} className="mt-1 text-xs text-red-600 dark:text-red-400">
                {priceRemoved
                  ? "A saved purchase price can be changed but not removed."
                  : "Enter the price as a dollar amount, like 250000."}
              </p>
            )}
          </>
        )}
      </FormField>
      {isRental && (
        <DepreciationFields
          landValue={landValue}
          onLandValueChange={setLandValue}
          landValueError={landValueError}
          placedInService={placedInService}
          onPlacedInServiceChange={setPlacedInService}
          placedInServiceError={placedInServiceError}
          maxDate={today}
        />
      )}
      <FormField label={RENTED_SINCE_MESSAGES.label}>
        {(field) => (
          <>
            <input
              type="date"
              value={rentedSince}
              onChange={(e) => setRentedSince(e.target.value)}
              aria-invalid={rentedSinceRemoved}
              aria-describedby={rentedSinceHelpId}
              className="w-full border rounded-md px-3 py-2 text-sm"
              {...field}
            />
            <p
              id={rentedSinceHelpId}
              className={rentedSinceRemoved ? "mt-1 text-xs text-red-600 dark:text-red-400" : "mt-1 text-xs text-muted-foreground"}
            >
              {rentedSinceRemoved ? RENTED_SINCE_MESSAGES.removed : RENTED_SINCE_MESSAGES.hint}
            </p>
          </>
        )}
      </FormField>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone} disabled={isLoading}>Cancel</Button>
        <LoadingButton onClick={handleSave} disabled={!canSave} isLoading={isLoading} loadingText="Saving...">
          Save
        </LoadingButton>
      </div>
    </div>
  );
}
