import { Link } from "react-router-dom";
import BagsFileButton from "@/games/wow-forever/components/owned/BagsFileButton";
import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { bagsReadText } from "@mygamingassistant/api-client/wow/lib/owned/bagsReadText";
import type { OwnedBagsNoticeProps } from "@/games/wow-forever/types/owned/ownedBagsNoticeProps";

const CLOCK_MS = 60_000;

/** Where "have it" comes from, how old it is, and the one-click way to refresh it. */
export default function OwnedBagsNotice({ owned }: OwnedBagsNoticeProps) {
  const now = useNow(CLOCK_MS);
  const { state, character, bagsSavedAt } = owned;
  if (state === "other-class") {
    return (
      <p data-testid="owned-notice" className="rounded-xl border bg-card p-3 text-sm text-muted-foreground">
        {OWNED_COPY.otherClass}
      </p>
    );
  }
  if (state === "no-character" || character === null) {
    return (
      <p data-testid="owned-notice" className="rounded-xl border bg-card p-3 text-sm">
        {OWNED_COPY.noCharacter}{" "}
        <Link to={CHARACTER_PAGE_PATH} className="inline-flex min-h-[44px] items-center text-primary underline underline-offset-2">
          {OWNED_COPY.findCharacter}
        </Link>
      </p>
    );
  }
  const read = bagsSavedAt === null ? null : bagsReadText(bagsSavedAt, now);
  return (
    <div data-testid="owned-notice" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
      <p className="min-w-0 flex-1">
        {read ? (
          <>
            {read.text}. {read.stale ? `${OWNED_COPY.oldReading} ` : ""}
          </>
        ) : (
          <>{OWNED_COPY.addBags} </>
        )}
        <span className="text-muted-foreground">{OWNED_COPY.sources}</span>
      </p>
      <BagsFileButton fullName={character} label={read ? OWNED_COPY.updateFile : OWNED_COPY.addFile} />
    </div>
  );
}
