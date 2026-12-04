import clsx from "clsx";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { formatSignedPercent } from "@mygamingassistant/api-client/wow/lib/hunterPets/formatHunterPets";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";

interface FamilyCardProps {
  family: HunterFamily;
  selected: boolean;
  /** Abilities this family can learn. */
  abilityCount: number;
  onToggle: () => void;
}

/** One family: icon, modifiers and diet. Pressing it narrows the abilities and beasts to this family. */
export default function FamilyCard({ family, selected, abilityCount, onToggle }: FamilyCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      data-testid="family-card"
      data-family={family.slug}
      className={clsx(
        "flex min-h-[44px] w-full flex-col gap-2 rounded-xl border bg-card p-3 text-left hover:bg-muted/40",
        selected && "border-primary ring-2 ring-primary",
      )}
    >
      <span className="flex items-center gap-2">
        <GameIcon icon={fileIcon(family.icon)} size={32} alt="" />
        <span className="font-medium">{family.name}</span>
        {family.isNew ? <span className="rounded border px-1.5 text-xs">{HUNTER_PETS_COPY.newInForever}</span> : null}
      </span>
      <span className="text-xs text-muted-foreground">
        {HUNTER_PETS_COPY.damage} {formatSignedPercent(family.damage)} · {HUNTER_PETS_COPY.armor}{" "}
        {formatSignedPercent(family.armor)} · {HUNTER_PETS_COPY.health} {formatSignedPercent(family.health)}
      </span>
      <span className="text-xs text-muted-foreground">
        {HUNTER_PETS_COPY.diet(family.diet)} · {HUNTER_PETS_COPY.abilityCount(abilityCount)}
      </span>
    </button>
  );
}
