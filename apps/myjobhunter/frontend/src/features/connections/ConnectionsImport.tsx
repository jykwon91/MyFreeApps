import { useRef, useState, type ChangeEvent } from "react";
import { ConfirmDialog, extractErrorMessage, LoadingButton, showError, showSuccess } from "@platform/ui";
import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { LINKEDIN_UPLOAD_EXTENSIONS } from "@myjobhunter/api-client/constants/linkedInUploadLimits";
import {
  useDeleteLinkedInConnectionsMutation,
  useGetLinkedInSummaryQuery,
  useImportLinkedInConnectionsMutation,
} from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import { formatShortDate } from "@myjobhunter/api-client/utils/formatShortDate";
import { linkedInFileProblem } from "@myjobhunter/api-client/utils/linkedInFileProblem";
import ListLoadError from "@/components/ListLoadError";

/** Import, replace or delete LinkedIn's connections export, with the steps for getting it. */
export default function ConnectionsImport() {
  const { data, isError, refetch } = useGetLinkedInSummaryQuery();
  const [importFile, { isLoading: isImporting }] = useImportLinkedInConnectionsMutation();
  const [deleteAll, { isLoading: isDeleting }] = useDeleteLinkedInConnectionsMutation();
  const [confirming, setConfirming] = useState(false);
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const hasImport = (data?.count ?? 0) > 0;

  async function handleFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    // So choosing the same file again still fires.
    event.target.value = "";
    if (!file) return;
    const problem = linkedInFileProblem(file);
    if (problem) {
      setOutcome({ ok: false, text: problem });
      return;
    }
    setOutcome(null);
    const form = new FormData();
    form.append("file", file);
    try {
      const result = await importFile(form).unwrap();
      const text = MESSAGES.imported(result.imported, result.skipped);
      setOutcome({ ok: true, text });
      showSuccess(text);
    } catch (err) {
      setOutcome({ ok: false, text: `${MESSAGES.importFailed}: ${extractErrorMessage(err)}` });
    }
  }

  async function confirmDelete(): Promise<void> {
    try {
      await deleteAll().unwrap();
      setOutcome(null);
      showSuccess(MESSAGES.removed);
      setConfirming(false);
    } catch (err) {
      showError(`${MESSAGES.removeFailed}: ${extractErrorMessage(err)}`);
    }
  }

  return (
    <section aria-label={MESSAGES.heading} className="border rounded-lg p-4 space-y-3">
      <h2 className="text-sm font-medium">{MESSAGES.heading}</h2>
      {!data && isError ? (
        <ListLoadError message={MESSAGES.loadFailed} retryLabel={MESSAGES.retry} onRetry={async () => refetch()} />
      ) : null}
      {!data && !isError ? <div className="h-4 w-2/3 rounded bg-muted animate-pulse" data-testid="connections-skeleton" /> : null}
      {data ? (
        <p className="text-sm text-muted-foreground">
          {hasImport && data.imported_at ? MESSAGES.count(data.count, formatShortDate(data.imported_at)) : MESSAGES.intro}
        </p>
      ) : null}
      <details open={data !== undefined && !hasImport} className="text-sm">
        <summary className="flex min-h-[44px] cursor-pointer items-center font-medium">{MESSAGES.stepsHeading}</summary>
        <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
          {MESSAGES.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">{MESSAGES.privacy}</p>
      </details>
      <input
        ref={input}
        type="file"
        accept={LINKEDIN_UPLOAD_EXTENSIONS.join(",")}
        aria-label={MESSAGES.fileLabel}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => void handleFile(event)}
      />
      <div className="flex flex-wrap gap-2">
        <LoadingButton
          isLoading={isImporting}
          loadingText={MESSAGES.importing}
          disabled={isDeleting}
          onClick={() => input.current?.click()}
          className="min-h-[44px]"
        >
          {hasImport ? MESSAGES.replace : MESSAGES.choose}
        </LoadingButton>
        {hasImport ? (
          <LoadingButton
            variant="secondary"
            isLoading={isDeleting}
            loadingText={MESSAGES.removing}
            disabled={isImporting}
            onClick={() => setConfirming(true)}
            className="min-h-[44px]"
          >
            {MESSAGES.remove}
          </LoadingButton>
        ) : null}
      </div>
      {outcome ? (
        <p role={outcome.ok ? "status" : "alert"} className={`text-sm ${outcome.ok ? "" : "text-destructive"}`}>
          {outcome.text}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirming}
        title={MESSAGES.removeTitle}
        description={MESSAGES.removeBody}
        confirmLabel={MESSAGES.remove}
        cancelLabel={MESSAGES.cancel}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={confirmDelete}
        onCancel={() => (isDeleting ? undefined : setConfirming(false))}
      />
    </section>
  );
}
