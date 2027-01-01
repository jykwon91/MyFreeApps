import type { Property } from "@mybookkeeper/api-client/types/property/property";
import { OptionSheet, PickerField } from "@platform/mobile";
import { useMemo, useState } from "react";
import { LEASE_HOUSE_MESSAGES as MESSAGES } from "../../constants/leaseHouse";
import { selectableProperties } from "../transactions/transactionEditValues";

interface LeaseHousePickerProps {
  properties: readonly Property[];
  value: string;
  onChange: (propertyId: string) => void;
  disabled: boolean;
  hint?: string;
  error?: string;
}

/** The houses to pick from. One no longer active is only listed while it is the lease's house, so an old lease still shows where it is filed. */
export default function LeaseHousePicker({ properties, value, onChange, disabled, hint, error }: LeaseHousePickerProps) {
  const [isPicking, setIsPicking] = useState(false);
  const options = useMemo(() => selectableProperties(properties, value).map((property) => ({ value: property.id, label: property.name })), [properties, value]);

  return (
    <>
      <PickerField
        disabled={disabled}
        error={error}
        hint={hint}
        label={MESSAGES.label}
        onPress={() => setIsPicking(true)}
        required
        valueLabel={options.find((option) => option.value === value)?.label ?? MESSAGES.choose}
      />
      <OptionSheet
        isOpen={isPicking}
        onClose={() => setIsPicking(false)}
        onSelect={(propertyId) => {
          setIsPicking(false);
          onChange(propertyId);
        }}
        options={options}
        title={MESSAGES.sheetTitle}
        value={value}
      />
    </>
  );
}
