import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DuplicateBankRecordNote from "@/app/features/transactions/DuplicateBankRecordNote";
import type { DuplicateTransaction } from "@mybookkeeper/api-client/types/transaction/DuplicateTransaction";

const PAPER: DuplicateTransaction = {
  id: "a",
  transaction_date: "2026-11-12",
  vendor: "Sample Plumbing",
  description: null,
  amount: "480.00",
  transaction_type: "expense",
  category: "maintenance",
  property_id: null,
  payment_method: null,
  channel: null,
  tags: [],
  status: "approved",
  source_document_id: null,
  source_file_name: null,
  is_manual: false,
  created_at: "2026-11-12T00:00:00Z",
  linked_document_ids: [],
};

const BANK: DuplicateTransaction = { ...PAPER, id: "b", transaction_date: "2026-11-16", amount: "500.00", is_bank_linked: true };

describe("DuplicateBankRecordNote", () => {
  it("says which amount and date are kept when one side came from the bank", () => {
    render(<DuplicateBankRecordNote txnA={PAPER} txnB={BANK} />);

    expect(screen.getByTestId("duplicate-bank-record-note")).toHaveTextContent("$500.00 on Nov 16, 2026");
  });

  it("says nothing for two document records", () => {
    render(<DuplicateBankRecordNote txnA={PAPER} txnB={{ ...PAPER, id: "b" }} />);

    expect(screen.queryByTestId("duplicate-bank-record-note")).not.toBeInTheDocument();
  });
});
