import { useCallback, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Upload, FileSpreadsheet, X, Loader2 } from "lucide-react";
import { useImportBankCsvMutation } from "@mybookkeeper/api-client/store/transactionsApi";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import { selectableFinancialAccounts } from "@mybookkeeper/api-client/utils/groupFinancialAccounts";
import { TRANSACTION_ACCOUNT_MESSAGES as ACCOUNT_MSG } from "@mybookkeeper/api-client/constants/transactionAccountMessages";
import type { ImportResult } from "@mybookkeeper/api-client/types/transaction/ImportResult";
import { bankImportFailure } from "@mybookkeeper/api-client/utils/bankImportFailure";
import { bankImportSummary, unreadableRowsNote } from "@mybookkeeper/api-client/utils/bankImportSummary";
import { Button, ModalDialog } from "@platform/ui";
import Select from "@/shared/components/ui/Select";

export interface BankStatementImportProps {
  properties: readonly Property[];
  /** The accounts a statement can be from; picking one files every row under it. */
  accounts: readonly FinancialAccount[];
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export default function BankStatementImport({ properties, accounts, onClose, onSuccess, onError }: BankStatementImportProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [propertyId, setPropertyId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [importBankCsv, { isLoading: importing }] = useImportBankCsvMutation();
  const [result, setResult] = useState<ImportResult | null>(null);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
    setResult(null);
  }, []);

  const handleImport = useCallback(async () => {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    try {
      const imported = await importBankCsv({
        form,
        propertyId: propertyId || undefined,
        accountId: accountId || undefined,
      }).unwrap();
      setResult(imported);
      onSuccess(bankImportSummary(imported));
    } catch (err: unknown) {
      onError(bankImportFailure(err));
    }
  }, [file, propertyId, accountId, importBankCsv, onSuccess, onError]);

  const unreadable = result ? unreadableRowsNote(result) : null;

  return (
    <ModalDialog
      testId="bank-statement-import-dialog"
      onClose={onClose}
      panelClassName="bg-card border rounded-lg shadow-lg w-full max-w-lg"
    >
      <div className="flex items-center justify-between px-6 py-4 border-b">
        <Dialog.Title className="text-base font-semibold">Import Bank Statement</Dialog.Title>
        <button type="button" onClick={onClose} aria-label="Close import modal" className="text-muted-foreground hover:text-foreground">
          <X size={18} />
        </button>
      </div>

      <div className="p-6 space-y-4">
        <div>
          <label className="text-sm font-medium mb-1 block">CSV File</label>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="w-full border-2 border-dashed rounded-lg p-6 text-center hover:border-primary/50 transition-colors"
          >
            {file ? (
              <div className="flex items-center justify-center gap-2 text-sm">
                <FileSpreadsheet size={18} className="text-green-600" />
                <span>{file.name}</span>
              </div>
            ) : (
              <div className="text-muted-foreground text-sm">
                <Upload size={24} className="mx-auto mb-2 opacity-50" />
                <p>Click to select a CSV file</p>
                <p className="text-xs mt-1">Supports Chase, Wells Fargo, Bank of America, and generic formats</p>
              </div>
            )}
          </button>
        </div>

        {accounts.length > 0 ? (
          <div>
            <label className="text-sm font-medium mb-1 block" htmlFor="bank-import-account">{ACCOUNT_MSG.importLabel}</label>
            <Select id="bank-import-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full" data-testid="bank-import-account-select">
              <option value="">{ACCOUNT_MSG.none}</option>
              {selectableFinancialAccounts(accounts, null).map((account) => (
                <option key={account.id} value={account.id}>{financialAccountLabel(account)}</option>
              ))}
            </Select>
          </div>
        ) : null}

        <div>
          <label className="text-sm font-medium mb-1 block">Property (optional)</label>
          <Select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className="w-full" aria-label="Property (optional)">
            <option value="">No property</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </div>

        {result ? (
          <div className="space-y-3">
            <div className="text-sm">
              <span className="font-medium">Format detected:</span>{" "}
              <span className="capitalize">{result.format_detected}</span>
            </div>
            {unreadable ? <p className="text-sm">{unreadable}</p> : null}
            {result.preview.length > 0 ? (
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Date</th>
                      <th className="text-left px-3 py-2">Vendor</th>
                      <th className="text-right px-3 py-2">Amount</th>
                      <th className="text-left px-3 py-2">Type</th>
                      <th className="text-left px-3 py-2">Category</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {result.preview.map((row, i) => (
                      <tr key={i} className="hover:bg-muted/40">
                        <td className="px-3 py-2">{row.date}</td>
                        <td className="px-3 py-2 truncate max-w-[120px]">{row.vendor ?? ""}</td>
                        <td className="px-3 py-2 text-right">${row.amount}</td>
                        <td className="px-3 py-2 capitalize">{row.transaction_type}</td>
                        <td className="px-3 py-2">{row.category.replace(/_/g, " ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex justify-end gap-2 px-6 py-4 border-t">
        <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
        <Button
          size="sm"
          onClick={handleImport}
          disabled={!file || importing}
        >
          {importing ? (
            <>
              <Loader2 size={14} className="mr-1.5 animate-spin" />
              Importing...
            </>
          ) : (
            <>
              <Upload size={14} className="mr-1.5" />
              Import
            </>
          )}
        </Button>
      </div>
    </ModalDialog>
  );
}
