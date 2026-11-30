import type { SplitSectionMode } from "@mybookkeeper/api-client/types/transaction/SplitSectionMode";
import type { PropertySplitEditorProps } from "./PropertySplitEditorProps";
import type { PropertySplitSummaryProps } from "./PropertySplitSummaryProps";

export interface PropertySplitBodyProps {
  mode: SplitSectionMode;
  editor: PropertySplitEditorProps;
  summary: PropertySplitSummaryProps;
  onStart: () => void;
}
