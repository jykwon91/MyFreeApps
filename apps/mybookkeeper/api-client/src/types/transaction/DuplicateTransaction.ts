import type { TransactionPropertySplit } from "./TransactionPropertySplit";

/**
 * The fields marked optional are sent by every current server. They are typed
 * optional because a phone build can reach a server that predates them, and the
 * Duplicates screen must still open: absent reads as "no shares", "not filed by
 * a person" and "not personal".
 */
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
  property_splits?: TransactionPropertySplit[];
  /** When a person filed the row. */
  filed_by_person_at?: string | null;
  /** A personal survivor has no property, so a merge into one keeps no placement. */
  transaction_scope?: string;
  payment_method: string | null;
  channel: string | null;
  tags: string[];
  status: string;
  source_document_id: string | null;
  source_file_name: string | null;
  is_manual: boolean;
  created_at: string;
  linked_document_ids: string[];
  /** A bank sync or CSV row: a merge or keep takes its amount and date. */
  is_bank_linked?: boolean;
}
