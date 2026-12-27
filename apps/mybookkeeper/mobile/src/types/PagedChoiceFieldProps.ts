import type { PagedChoices } from "./PagedChoices";
import type { PagedPickerLoad } from "./PagedPickerLoad";

export interface PagedChoiceFieldProps<Pages extends PagedPickerLoad> {
  choices: PagedChoices<Pages>;
  /** The chosen id, or "" for none. */
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
  label: string;
  noneLabel: string;
  loadingLabel: string;
  failedMessage: string;
  loadingMoreLabel: string;
  showMoreLabel: string;
}
