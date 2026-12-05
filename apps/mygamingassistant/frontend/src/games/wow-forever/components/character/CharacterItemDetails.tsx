import clsx from "clsx";
import { CHARACTER_BONUS_TEXT } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { characterItemDetailLines } from "@mygamingassistant/api-client/wow/lib/character/characterItemDetailLines";
import type { CharacterItem } from "@mygamingassistant/api-client/wow/types/character/characterItem";
import type { CharacterItemDetailKind } from "@mygamingassistant/api-client/wow/types/character/characterItemDetailKind";

const GOLD_LINE = "text-amber-700 dark:text-amber-300";

const LINE_CLASSES: Readonly<Record<CharacterItemDetailKind, string>> = {
  plain: "",
  bonus: CHARACTER_BONUS_TEXT,
  highlight: GOLD_LINE,
  muted: "text-muted-foreground",
  flavour: clsx("italic", GOLD_LINE),
};

/** The rest of the item's in-game tooltip: type, damage, spells, set, requirements, flavour text. */
export default function CharacterItemDetails({ item }: { item: CharacterItem }) {
  return (
    <div className="mt-2 space-y-0.5 border-t pt-2 text-xs" data-testid="character-item-details">
      {characterItemDetailLines(item).map((line) => (
        <p key={line.key} className={LINE_CLASSES[line.kind] || undefined}>
          {line.text}
          {line.aside ? <span className="ml-3">{line.aside}</span> : null}
        </p>
      ))}
    </div>
  );
}
