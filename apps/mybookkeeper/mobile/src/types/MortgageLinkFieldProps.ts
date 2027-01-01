export interface MortgageLinkFieldProps {
  /** A mortgage's id, or "" for none. */
  value: string;
  onChange: (mortgageId: string) => void;
  disabled: boolean;
}
