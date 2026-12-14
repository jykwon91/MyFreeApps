import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { ConfirmDialog, extractErrorMessage, isNotFound, LoadingButton, showError, showSuccess } from "@platform/ui";
import { PERSON_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { useDeletePersonMutation, useListCompanyPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { splitPeopleByApplication } from "@myjobhunter/api-client/utils/splitPeopleByApplication";
import type { PeopleListProps } from "@/types/people/people-list-props";
import type { PeopleSectionProps } from "@/types/people/people-section-props";
import type { PersonDialogTarget } from "@/types/people/person-dialog-target";
import CompanyConnections from "@/features/connections/CompanyConnections";
import PeopleList from "./PeopleList";
import PeopleListSkeleton from "./PeopleListSkeleton";
import PersonDialog from "./PersonDialog";

/**
 * The people saved at a company: add, edit, and remove after asking. On an application (drawer and
 * page) they're split into that application's and the others at the company.
 */
export default function PeopleSection({ companyId, companyName, applicationId }: PeopleSectionProps) {
  const { currentData, isError, isFetching, refetch } = useListCompanyPeopleQuery(companyId);
  const [deletePerson, { isLoading: isRemoving }] = useDeletePersonMutation();
  const [target, setTarget] = useState<PersonDialogTarget | null>(null);
  const [removing, setRemoving] = useState<Person | null>(null);

  async function confirmRemove(): Promise<void> {
    if (!removing) return;
    try {
      await deletePerson({ id: removing.id, companyId }).unwrap();
      showSuccess(MESSAGES.removed);
      setRemoving(null);
    } catch (err) {
      // A 404 means they're already gone (removed elsewhere, or a double submit): the outcome asked for.
      if (isNotFound(err)) {
        showSuccess(MESSAGES.removed);
        setRemoving(null);
        return;
      }
      showError(`${MESSAGES.removeFailed}: ${extractErrorMessage(err)}`);
    }
  }

  const listProps: Omit<PeopleListProps, "people" | "emptyText"> = {
    onEdit: (person) => setTarget({ mode: "edit", person }),
    onRemove: setRemoving,
    removingId: isRemoving ? (removing?.id ?? null) : null,
  };

  let body: ReactNode;
  if (!currentData && isError && !isFetching) {
    body = (
      <div className="flex flex-col items-start gap-2 border rounded-lg p-3 bg-muted/30">
        <p role="alert" className="text-sm text-destructive">{MESSAGES.loadFailed}</p>
        <LoadingButton variant="secondary" isLoading={false} loadingText={MESSAGES.retry} onClick={() => void refetch()} className="min-h-[44px]">
          {MESSAGES.retry}
        </LoadingButton>
      </div>
    );
  } else if (!currentData) {
    body = <PeopleListSkeleton />;
  } else if (applicationId === undefined) {
    body = <PeopleList people={currentData.items} emptyText={MESSAGES.empty} {...listProps} />;
  } else {
    const { forApplication, others } = splitPeopleByApplication(currentData.items, applicationId);
    body = (
      <div className="space-y-3">
        <div>
          <h3 className="text-xs font-medium text-muted-foreground mb-2">{MESSAGES.forApplication}</h3>
          <PeopleList people={forApplication} emptyText={MESSAGES.emptyForApplication} {...listProps} />
        </div>
        {others.length > 0 ? (
          <div>
            <h3 className="text-xs font-medium text-muted-foreground mb-2">{MESSAGES.othersAt(companyName ?? MESSAGES.thisCompany)}</h3>
            <PeopleList people={others} emptyText="" {...listProps} />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <section aria-label={MESSAGES.heading}>
      <header className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-medium">{MESSAGES.heading}</h2>
        <button
          type="button"
          onClick={() => setTarget({ mode: "add" })}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs border border-input rounded-md hover:bg-muted"
        >
          <Plus size={12} aria-hidden="true" />
          {MESSAGES.add}
        </button>
      </header>
      {body}
      <CompanyConnections companyId={companyId} companyName={companyName} applicationId={applicationId} />
      {target !== null ? (
        <PersonDialog
          key={target.mode === "edit" ? target.person.id : "add"}
          target={target}
          companyId={companyId}
          applicationId={applicationId}
          onClose={() => setTarget(null)}
          onOpenExisting={(person) => setTarget({ mode: "edit", person })}
        />
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        title={MESSAGES.removeTitle}
        description={removing ? MESSAGES.removeBody(personDisplayName(removing)) : ""}
        confirmLabel={MESSAGES.remove}
        cancelLabel={MESSAGES.cancel}
        variant="danger"
        isLoading={isRemoving}
        onConfirm={confirmRemove}
        onCancel={() => (isRemoving ? undefined : setRemoving(null))}
      />
    </section>
  );
}
