import { Landmark } from "lucide-react";
import type { DuplicateTransaction } from "@mybookkeeper/api-client/types/transaction/DuplicateTransaction";
import { bankRecordNote } from "@mybookkeeper/api-client/utils/bankRecord";

export interface DuplicateBankRecordNoteProps {
  txnA: DuplicateTransaction;
  txnB: DuplicateTransaction;
}

export default function DuplicateBankRecordNote({ txnA, txnB }: DuplicateBankRecordNoteProps) {
  const note = bankRecordNote(txnA, txnB);
  if (note === null) return null;
  return (
    <p className="flex items-start gap-2 px-4 pb-3 text-sm text-muted-foreground" data-testid="duplicate-bank-record-note">
      <Landmark size={14} className="mt-0.5 shrink-0" />
      {note}
    </p>
  );
}
