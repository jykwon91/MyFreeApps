import type { MergeFieldOverrides } from "./MergeFieldOverrides";

export interface MergeDuplicatesRequest {
  transaction_a_id: string;
  transaction_b_id: string;
  surviving_id: string;
  field_overrides: MergeFieldOverrides;
}
