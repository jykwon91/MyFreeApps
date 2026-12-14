/**
 * Full-page application detail. The drawer is the primary surface now —
 * this page exists for deep-links from email/notifications and the
 * "Open in full page" affordance in the drawer header.
 *
 * Composes the same sections the drawer uses so the two surfaces stay in
 * sync. Bigger viewport gets the same content but laid out wider.
 */
import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ChevronLeft, Trash2, Archive } from "lucide-react";
import {
  Badge,
  ConfirmDialog,
  showSuccess,
  showError,
  extractErrorMessage,
} from "@platform/ui";
import ApplicationCompanyName from "@/features/applications/ApplicationCompanyName";
import ApplicationDetailSkeleton from "@/features/applications/ApplicationDetailSkeleton";
import OverviewSection from "@/features/applications/sections/OverviewSection";
import EventsSection from "@/features/applications/sections/EventsSection";
import DocumentsSection from "@/features/applications/sections/DocumentsSection";
import PeopleSection from "@/features/people/PeopleSection";
import FindOnLinkedIn from "@/features/linkedin/FindOnLinkedIn";
import NotesSection from "@/features/applications/sections/NotesSection";
import { formatRemoteType } from "@myjobhunter/api-client/utils/formatRemoteType";
import { getStageColor } from "@/lib/stage-color";
import { useStageMove } from "@/features/applications/useStageMove";
import {
  useGetApplicationQuery,
  useDeleteApplicationMutation,
  useUpdateApplicationMutation,
} from "@myjobhunter/api-client/store/applicationsApi";
import { useGetCompanyQuery } from "@myjobhunter/api-client/store/companiesApi";
import { currentKanbanColumn } from "@myjobhunter/api-client/utils/currentKanbanColumn";
import { KANBAN_COLUMN_LABELS } from "@myjobhunter/api-client/constants/kanbanColumnLabels";
import { KANBAN_COLUMN_ORDER } from "@myjobhunter/api-client/constants/kanbanColumnOrder";
import type { KanbanColumn } from "@myjobhunter/api-client/types/kanban/kanban-column";

export default function ApplicationDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: app, isLoading, error } = useGetApplicationQuery(id ?? "", {
    skip: !id,
  });
  const { currentData: company, isError: companyFailed, refetch: refetchCompany } = useGetCompanyQuery(app?.company_id ?? "", {
    skip: !app?.company_id,
  });
  const [deleteApplication, { isLoading: deleting }] = useDeleteApplicationMutation();
  const [updateApplication, { isLoading: updating }] = useUpdateApplicationMutation();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  // The detail endpoint eager-loads the events, newest first.
  const currentColumn: KanbanColumn = currentKanbanColumn(app?.events ?? []);
  const { selectedColumn, isMoving, moveTo } = useStageMove(id ?? "", currentColumn);

  if (isLoading) {
    return <ApplicationDetailSkeleton />;
  }

  // A failed refetch keeps the application on screen; the message is for when there is none to show.
  if (!app) {
    const errorStatus =
      error && typeof error === "object" && "status" in error
        ? (error as { status: number }).status
        : null;
    return (
      <div className="p-4 sm:p-8 flex flex-col items-center text-center gap-4 py-20">
        <p className="text-4xl font-bold text-muted-foreground">{errorStatus ?? 404}</p>
        <h1 className="text-xl font-semibold">
          {errorStatus === 404 || errorStatus === null
            ? "I couldn't find that application — it may have been deleted."
            : "Couldn't load that application."}
        </h1>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline mt-2"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to dashboard
        </Link>
      </div>
    );
  }

  async function handleArchive() {
    if (!app) return;
    try {
      await updateApplication({
        id: app.id,
        patch: { archived: !app.archived },
      }).unwrap();
      showSuccess(app.archived ? "Application restored" : "Application archived");
    } catch (err) {
      showError(`Couldn't archive: ${extractErrorMessage(err)}`);
    }
  }

  async function handleDelete() {
    if (!app) return;
    try {
      await deleteApplication(app.id).unwrap();
      showSuccess("Application deleted");
      setConfirmDeleteOpen(false);
      navigate("/dashboard");
    } catch (err) {
      showError(`Couldn't delete: ${extractErrorMessage(err)}`);
      setConfirmDeleteOpen(false);
    }
  }

  const remoteLabel = formatRemoteType(app.remote_type);

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="w-4 h-4" />
        Back to dashboard
      </Link>

      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">{app.role_title}</h1>
          <ApplicationCompanyName name={company?.name} isError={companyFailed} onRetry={refetchCompany} />
          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <Badge label={KANBAN_COLUMN_LABELS[currentColumn]} color={getStageColor(currentColumn)} />
            {app.archived ? <Badge label="Archived" color="gray" /> : null}
            {remoteLabel ? <Badge label={remoteLabel} color="blue" /> : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedColumn}
            onChange={(e) => void moveTo(e.target.value as KanbanColumn)}
            disabled={isMoving}
            className="text-xs border rounded-md px-2 py-1 bg-card"
            aria-label="Change stage"
          >
            {KANBAN_COLUMN_ORDER.map((col) => (
              <option key={col} value={col}>
                {KANBAN_COLUMN_LABELS[col]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleArchive()}
            disabled={updating}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-input rounded-md hover:bg-muted disabled:opacity-50"
          >
            <Archive size={14} />
            {app.archived ? "Restore" : "Archive"}
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            disabled={deleting}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm border rounded-md hover:bg-destructive/10 text-destructive disabled:opacity-50"
          >
            <Trash2 size={14} />
            Delete
          </button>
        </div>
      </header>

      <OverviewSection application={app} />
      <NotesSection applicationId={app.id} initialValue={app.notes ?? ""} />
      <EventsSection applicationId={app.id} />
      <DocumentsSection applicationId={app.id} />
      <PeopleSection companyId={app.company_id} companyName={company?.name} applicationId={app.id} />
      {company || !companyFailed ? (
        <FindOnLinkedIn key={app.company_id} companyName={company?.name} roleTitle={app.role_title} />
      ) : null}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete this application?"
        description="This soft-deletes the application — it won't appear in the kanban or list. The data is retained for audit."
        confirmLabel="Delete"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
