import { useId, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { showError, showSuccess, TabPanel, Tabs } from "@platform/ui";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import type { OutreachDraftKind } from "@myjobhunter/api-client/types/person/outreach-draft-kind";
import { defaultOutreachDraftKind } from "@myjobhunter/api-client/utils/defaultOutreachDraftKind";
import { outreachSentStatus } from "@myjobhunter/api-client/utils/outreachSentStatus";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { personProfileUrl } from "@myjobhunter/api-client/utils/personLinkUrls";
import type { PersonDraftDialogProps } from "@/types/people/person-draft-dialog-props";
import OutreachDraftPanel from "./OutreachDraftPanel";
import OutreachSentPrompt from "./OutreachSentPrompt";
import { useAiEnabled } from "@/hooks/useAiEnabled";
import { useOutreachDrafts } from "./useOutreachDrafts";

const TABS: ReadonlyArray<{ value: OutreachDraftKind; label: string }> = [
  { value: "connection_note", label: MESSAGES.noteTab },
  { value: "follow_up", label: MESSAGES.followUpTab },
];

function tabClassName(selected: boolean): string {
  const state = selected ? "border-primary font-medium" : "border-transparent text-muted-foreground";
  return `min-h-[44px] px-3 text-sm border-b-2 ${state}`;
}

/**
 * Drafts, edits and copies a LinkedIn message to one person. Edits are saved on leaving the text,
 * copying and closing. The app sends nothing and never calls LinkedIn: opening the profile is an
 * ordinary new tab. Marking it sent closes the dialog: on the People page the new status can filter
 * the person's row (and this with it) off the list, so it ends the same way everywhere. Sits above the application drawer (z-60).
 */
export default function PersonDraftDialog({ person, onClose }: PersonDraftDialogProps) {
  const [kind, setKind] = useState<OutreachDraftKind>(() => defaultOutreachDraftKind(person.status));
  const [copied, setCopied] = useState<OutreachDraftKind | null>(null);
  const { texts, setText, isTooLong, save, markSent, write, writing, isSaving } = useOutreachDrafts(person);
  const aiEnabled = useAiEnabled();
  const idPrefix = useId();
  const profileUrl = person.linkedin_url ? personProfileUrl(person.linkedin_url) : null;
  const sentStatus = copied === kind ? outreachSentStatus(kind, person.status) : null;

  function close(): void {
    // A draft still being written replaces the text on the server, so there is nothing to save over it.
    if (writing !== "connection_note") save("connection_note");
    if (writing !== "follow_up") save("follow_up");
    onClose();
  }

  function copy(openProfile: boolean): void {
    // Both start inside the click: browsers refuse a clipboard write or a new tab after a wait.
    const written = navigator.clipboard.writeText(texts[kind]);
    if (openProfile && profileUrl) window.open(profileUrl, "_blank", "noopener,noreferrer");
    save(kind);
    written.then(
      () => {
        setCopied(kind);
        showSuccess(MESSAGES.copied);
      },
      () => showError(MESSAGES.copyFailed),
    );
  }

  return (
    <Dialog.Root open onOpenChange={(open) => (open ? undefined : close())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-[70]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-y-auto bg-card border rounded-lg shadow-lg z-[70] p-4 sm:p-6 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <Dialog.Title className="min-w-0 break-words text-lg font-semibold">
              {MESSAGES.title(personDisplayName(person))}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={MESSAGES.close}
                className="inline-flex shrink-0 items-center justify-center min-h-[44px] min-w-[44px] text-muted-foreground hover:text-foreground"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-sm text-muted-foreground">{MESSAGES.hint}</Dialog.Description>
          <Tabs
            tabs={TABS}
            value={kind}
            onChange={setKind}
            idPrefix={idPrefix}
            ariaLabel={MESSAGES.tabsLabel}
            className="flex gap-1 border-b"
            tabClassName={tabClassName}
          />
          <TabPanel idPrefix={idPrefix} value={kind}>
            <OutreachDraftPanel
              key={kind}
              kind={kind}
              text={texts[kind]}
              isTooLong={isTooLong(kind)}
              isWriting={writing === kind}
              isBusy={writing !== null}
              isSaving={isSaving}
              canWrite={aiEnabled}
              profileUrl={profileUrl}
              onChange={(text) => setText(kind, text)}
              onBlur={() => save(kind)}
              onWrite={() => void write(kind)}
              onCopy={copy}
            />
          </TabPanel>
          {sentStatus ? <OutreachSentPrompt status={sentStatus} onMark={markSent} onMarked={close} /> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
