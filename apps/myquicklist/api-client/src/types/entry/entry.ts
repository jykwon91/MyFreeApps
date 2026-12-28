import type { CategoryStatus } from "./category-status";
import type { ConsumeTag } from "./consume-tag";

/** One captured note (app.schemas.quick_list.entry_response). */
export interface Entry {
  id: string;
  list_id: string;
  text: string;
  /** The id the device made when the note was jotted; sending it again returns this entry. */
  client_id: string;
  captured_at: string;
  category_status: CategoryStatus;
  confidence: number | null;
  /** Why the categorizer left it unsorted (an Anthropic error type or ours), else null. */
  category_error: string | null;
  /** The list an unsure categorizer leaned towards, offered as a one-tap confirm. */
  suggested_list_id: string | null;
  done: boolean;
  consume_tag: ConsumeTag | null;
  created_at: string;
  updated_at: string;
}
