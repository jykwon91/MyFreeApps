import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { isPersonStatus } from "@myjobhunter/api-client/utils/isPersonStatus";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { OptionSheet } from "@platform/mobile";
import { useState } from "react";
import { PERSON_STATUS_CHOICES } from "../../constants/personStatusChoices";
import type { OutreachSheet } from "../../types/OutreachSheet";
import type { PersonOutreachActions } from "../../types/PersonOutreachActions";
import type { PersonOutreachHostProps } from "../../types/PersonOutreachHostProps";
import DraftSheet from "./DraftSheet";
import FollowUpSheet from "./FollowUpSheet";
import { PersonOutreachContext } from "./PersonOutreachContext";
import { usePersonStatusChange } from "./usePersonStatusChange";

/**
 * Owns the status, follow-up date and message drafting sheets for every person card inside it, so a card that leaves
 * the list (a reload, or a status that no filter shows) doesn't take an open sheet with it.
 */
export default function PersonOutreachHost({ companyId, children }: PersonOutreachHostProps) {
  const { isSaving, change } = usePersonStatusChange();
  const [sheet, setSheet] = useState<OutreachSheet | null>(null);
  const close = () => setSheet(null);
  const actions: PersonOutreachActions = {
    isSaving,
    chooseStatus: (person: Person) => setSheet({ kind: "status", person }),
    chooseDate: (person: Person) => setSheet({ kind: "date", person }),
    chooseDraft: (person: Person) => setSheet({ kind: "draft", person }),
  };

  return (
    <PersonOutreachContext.Provider value={actions}>
      {children}
      {sheet?.kind === "status" ? (
        <OptionSheet
          description={personDisplayName(sheet.person)}
          isOpen
          onClose={close}
          onSelect={(next) => {
            close();
            if (isPersonStatus(next) && next !== sheet.person.status) void change(sheet.person, next);
          }}
          options={PERSON_STATUS_CHOICES}
          title={MESSAGES.statusTitle}
          value={isPersonStatus(sheet.person.status) ? sheet.person.status : null}
        />
      ) : null}
      {sheet?.kind === "date" ? <FollowUpSheet onClose={close} person={sheet.person} /> : null}
      {sheet?.kind === "draft" ? <DraftSheet companyId={companyId} key={sheet.person.id} onClose={close} onMarkSent={(current, status) => change(current, status, false)} person={sheet.person} /> : null}
    </PersonOutreachContext.Provider>
  );
}
