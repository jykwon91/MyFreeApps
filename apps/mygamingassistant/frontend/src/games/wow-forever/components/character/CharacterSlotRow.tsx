import { useState } from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import CharacterItemLines from "@/games/wow-forever/components/character/CharacterItemLines";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { characterItemQuality } from "@mygamingassistant/api-client/wow/lib/character/characterItemQuality";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { PaperDollSlot } from "@mygamingassistant/api-client/wow/types/character/paperDollSlot";
import type { SlotContent } from "@mygamingassistant/api-client/wow/types/character/slotContent";
import { characterItemExtraLines, characterItemStatLines } from "@mygamingassistant/api-client/wow/lib/character/characterItemDetailLines";
import { knownItemLevel } from "@mygamingassistant/api-client/wow/lib/character/knownItemLevel";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

interface CharacterSlotRowProps {
  slot: PaperDollSlot;
  content: SlotContent;
}

/** One gear socket: the item's tooltip stacked as the game stacks it, with the set, requirements and flavour behind a click. */
export default function CharacterSlotRow({ slot, content }: CharacterSlotRowProps) {
  const [open, setOpen] = useState(false);
  if (content.kind !== "item") {
    return (
      <li className="flex min-h-[52px] items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
        <span className="h-8 w-8 shrink-0 rounded border border-dashed" aria-hidden />
        <span>
          <span className="font-medium">{slot.label}:</span> {CHARACTER_COPY.emptySlot[content.kind]}
        </span>
      </li>
    );
  }
  const { item } = content;
  const level = knownItemLevel(item.item_level);
  const extra = characterItemExtraLines(item);
  return (
    <li className="space-y-1 rounded-lg border bg-card px-3 py-2">
      <div className="flex items-center gap-2">
        <GameIcon icon={itemIcon(item.item_id)} size={32} alt="" />
        <h3 className={clsx("min-w-0 flex-1 text-sm font-medium", QUALITY_TEXT_CLASSES[characterItemQuality(item.quality)])}>
          {item.name}
        </h3>
        {level === null ? null : <span className="shrink-0 text-xs text-muted-foreground">{CHARACTER_COPY.shortItemLevel(level)}</span>}
      </div>
      <CharacterItemLines lines={characterItemStatLines(item)} testId="character-item-stats" />
      {item.durability_low ? (
        <span className="inline-block rounded bg-amber-100 px-1.5 text-xs text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
          {CHARACTER_COPY.repairSoon}
        </span>
      ) : null}
      {extra.length > 0 ? (
        <>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={CHARACTER_COPY.itemExtraToggle(open, item.name)}
            className="flex min-h-[44px] w-full items-center gap-1 border-t text-xs text-muted-foreground"
          >
            {open ? CHARACTER_COPY.itemExtraLess : CHARACTER_COPY.itemExtraMore}
            <ChevronDown className={clsx("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
          {open ? <CharacterItemLines lines={extra} testId="character-item-details" /> : null}
        </>
      ) : null}
    </li>
  );
}
