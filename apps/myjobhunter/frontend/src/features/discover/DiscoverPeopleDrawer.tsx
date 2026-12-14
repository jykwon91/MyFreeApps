import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { DISCOVER_PEOPLE_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/discoverPeopleMessages";
import FindOnLinkedIn from "@/features/linkedin/FindOnLinkedIn";
import PeopleSection from "@/features/people/PeopleSection";
import type { DiscoverPeopleDrawerProps } from "@/types/discover/discover-people-drawer-props";

/** The people at a posting's company, and the searches that find more. The person dialog opens above it. */
export default function DiscoverPeopleDrawer({ target, onClose }: DiscoverPeopleDrawerProps) {
  return (
    <Dialog.Root open={target !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/40 z-[60]" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-[60] w-full sm:max-w-[480px] bg-card shadow-xl border-l flex flex-col" aria-describedby={undefined}>
          {target ? (
            <>
              <header className="flex items-center justify-between gap-3 px-6 py-3 border-b">
                <Dialog.Title className="text-base font-semibold min-w-0 break-words">{MESSAGES.title(target.companyName)}</Dialog.Title>
                <Dialog.Close asChild>
                  <button type="button" aria-label={MESSAGES.close} className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] shrink-0 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                    <X size={18} />
                  </button>
                </Dialog.Close>
              </header>
              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
                <PeopleSection companyId={target.companyId} companyName={target.companyName} />
                <FindOnLinkedIn key={target.companyId} companyName={target.companyName} roleTitle={target.roleTitle} />
              </div>
            </>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
