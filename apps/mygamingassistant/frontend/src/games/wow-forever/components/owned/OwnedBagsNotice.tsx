import { useState } from "react";
import { Link } from "react-router-dom";
import BagsFileButton from "@/games/wow-forever/components/owned/BagsFileButton";
import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { bagsReadText } from "@mygamingassistant/api-client/wow/lib/owned/bagsReadText";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";

/** Where "have it" comes from, how old it is, and the one-click way to refresh it. */
export default function OwnedBagsNotice({ owned }: { owned: OwnedItems }) {
  const [now] = useState(Date.now);
  const { state, character, bagsSavedAt } = owned;
  if (state === "other-class") return null;
  if (state === "no-character" || character === null) {
    return (
      <p data-testid="owned-notice" className="rounded-xl border bg-card p-3 text-sm">
        Choose your character and MGA ticks what you wear and carry.{" "}
        <Link to={CHARACTER_PAGE_PATH} className="inline-flex min-h-[44px] items-center text-primary underline underline-offset-2">
          Find my character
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
            {read.text}. {read.stale ? "Old: add your bags again if you've played since. " : ""}
          </>
        ) : (
          <>Add your bags and bank so MGA can tick what you carry. </>
        )}
        <span className="text-muted-foreground">What you wear is from Blizzard, as of your last log out. Bags are only as new as the file.</span>
      </p>
      <BagsFileButton fullName={character} label={read ? "Update from Syndicator.lua" : "Add Syndicator.lua"} />
    </div>
  );
}
