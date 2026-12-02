import type { TransactionPropertySplit } from "./TransactionPropertySplit";

export interface DuplicateTransaction {
  id: string;
  transaction_date: string;
  vendor: string | null;
  description: string | null;
  amount: string;
  transaction_type: string;
  category: string;
  /** Null for a split row: its shares in `property_splits` are its placement. */
  property_id: string | null;
  property_splits: TransactionPropertySplit[];
  /** When a person filed the row, which decides whose placement wins a merge. */
  filed_by_person_at: string | null;
  payment_method: string | null;
  channel: string | null;
  tags: string[];
  status: string;
  source_document_id: string | null;
  source_file_name: string | null;
  is_manual: boolean;
  created_at: string;
  linked_document_ids: string[];
}
