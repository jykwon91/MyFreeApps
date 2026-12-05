/** The words of one editable contact field on a tenant (email, alternate email or phone). */
export interface ContactFieldMessages {
  label: string;
  add: string;
  change: string;
  save: string;
  saving: string;
  cancel: string;
  saved: string;
  removed: string;
  invalid: string;
  failed: string;
  /** Said on the field when the server refuses it as their other address. Email fields only. */
  duplicate?: string;
}
