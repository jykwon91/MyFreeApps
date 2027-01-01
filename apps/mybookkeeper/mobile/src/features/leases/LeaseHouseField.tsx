import { FieldError } from "@platform/mobile";
import { LEASE_HOUSE_MESSAGES as MESSAGES } from "../../constants/leaseHouse";
import LeaseHousePicker from "./LeaseHousePicker";
import LeaseHousesGate from "./LeaseHousesGate";

interface LeaseHouseFieldProps {
  value: string;
  onChange: (propertyId: string) => void;
  /** The value came from the applicant's inquiry listing, not from the owner. */
  isPrefilled: boolean;
  /** The starting house is still being looked up. */
  isLoading: boolean;
  disabled: boolean;
  /** Shown in place of the hint once the owner has tried to go on without a house. */
  error?: string;
}

/** The required "which house is this lease for?" question on the new-lease and import screens. */
export default function LeaseHouseField({ value, onChange, isPrefilled, isLoading, disabled, error }: LeaseHouseFieldProps) {
  return (
    <LeaseHousesGate isLoading={isLoading}>
      {(properties) => (
        <>
          <LeaseHousePicker disabled={disabled} error={error} hint={isPrefilled ? MESSAGES.prefilledHint : MESSAGES.hint} onChange={onChange} properties={properties} value={value} />
          <FieldError message={error} name={MESSAGES.label} />
        </>
      )}
    </LeaseHousesGate>
  );
}
