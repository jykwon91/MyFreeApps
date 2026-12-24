import type { AttributionPropertySummary } from "@mybookkeeper/api-client/types/attribution/attribution-property-summary";

export interface AttributionHousePickerProps {
  /** Which payment this group belongs to, so two cards on one page never share radio names. */
  groupId: string;
  houses: AttributionPropertySummary[];
  value: string;
  onChange: (propertyId: string) => void;
  /** Another action on the card is in flight. */
  disabled: boolean;
}

/** The houses a tenant holds a lease at on the payment's date. Nothing is preselected: the host picks. */
export default function AttributionHousePicker({ groupId, houses, value, onChange, disabled }: AttributionHousePickerProps) {
  return (
    <fieldset data-testid="attribution-house-picker" className="space-y-1 pt-1" disabled={disabled}>
      <legend className="sr-only">Which house is this payment for?</legend>
      {houses.map((house) => {
        const inputId = `${groupId}-house-${house.id}`;
        return (
          <label
            key={house.id}
            htmlFor={inputId}
            className="flex items-center gap-2 min-h-[44px] px-2 border rounded cursor-pointer text-sm"
          >
            <input
              id={inputId}
              type="radio"
              name={`${groupId}-house`}
              value={house.id}
              checked={value === house.id}
              onChange={() => onChange(house.id)}
              className="h-4 w-4 shrink-0"
            />
            <span className="truncate">{house.name}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
