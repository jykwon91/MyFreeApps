import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { extractErrorMessage, LoadingButton, MENU_ITEM_FOCUS_CLASS, showError, showSuccess, StatusBadge } from "@platform/ui";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { PERSON_STATUS_LABELS } from "@myjobhunter/api-client/constants/personStatusLabels";
import { PERSON_STATUS_ORDER } from "@myjobhunter/api-client/constants/personStatusOrder";
import { useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import { formatPersonStatus } from "@myjobhunter/api-client/utils/formatPersonStatus";
import { isPersonStatus } from "@myjobhunter/api-client/utils/isPersonStatus";
import { personChangedMessage } from "@myjobhunter/api-client/utils/personChangedMessage";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { personStatusTone } from "@myjobhunter/api-client/utils/personStatusTone";
import { statusChangedMessage } from "@myjobhunter/api-client/utils/statusChangedMessage";
import type { PersonOutreachProps } from "@/types/people/person-outreach-props";

/** The status pill, which opens a menu of statuses. The menu sits above the dialog and drawer it may be in. */
export default function PersonStatusMenu({ person }: PersonOutreachProps) {
  const [updatePerson, { isLoading }] = useUpdatePersonMutation();
  const label = formatPersonStatus(person.status);
  // The tone "accent" is for phone chips; no outreach status uses it.
  const tone = personStatusTone(person.status);

  async function handleChange(status: string): Promise<void> {
    if (!isPersonStatus(status) || status === person.status) return;
    try {
      const saved = await updatePerson({ id: person.id, patch: { status }, expectedUpdatedAt: person.updated_at }).unwrap();
      showSuccess(statusChangedMessage(saved));
    } catch (err) {
      // Changed elsewhere: the menu already shows them as they are now.
      showError(personChangedMessage(err) ?? `${MESSAGES.statusFailed}: ${extractErrorMessage(err)}`);
    }
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <LoadingButton
          variant="ghost"
          size="sm"
          isLoading={isLoading}
          loadingText={MESSAGES.saving}
          aria-label={MESSAGES.statusLabel(label, personDisplayName(person))}
          className="min-h-[44px] min-w-[44px] px-1"
        >
          <span className="flex items-center gap-1">
            <StatusBadge tone={tone === "accent" ? "info" : tone} label={label} />
            <ChevronDown size={14} aria-hidden="true" />
          </span>
        </LoadingButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={4} className="z-[80] min-w-[10rem] rounded-md border bg-card p-1 shadow-md">
          <DropdownMenu.Label className="px-3 py-1.5 text-xs text-muted-foreground">{MESSAGES.statusTitle}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={person.status} onValueChange={(value) => void handleChange(value)}>
            {PERSON_STATUS_ORDER.map((status) => (
              <DropdownMenu.RadioItem
                key={status}
                value={status}
                className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded px-3 text-sm ${MENU_ITEM_FOCUS_CLASS} data-[state=checked]:font-semibold`}
              >
                <span className="flex w-4 shrink-0 justify-center">
                  <DropdownMenu.ItemIndicator>
                    <Check className="w-4 h-4" aria-hidden="true" />
                  </DropdownMenu.ItemIndicator>
                </span>
                {PERSON_STATUS_LABELS[status]}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
