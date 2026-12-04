import ItemNameList from "@/games/wow-forever/components/shared/ItemNameList";
import { levelRange } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { skillToSkinRange } from "@mygamingassistant/api-client/wow/gathering/skinBandText";
import type { LeatherBracket } from "@mygamingassistant/api-client/wow/types/gathering/leatherBracket";

interface SkinningLeatherRowProps {
  bracket: LeatherBracket;
  /** Beasts in your band are in this bracket. */
  yours: boolean;
}

/** "Level 11–21 · skill 10–105 · Light Leather, …" */
export default function SkinningLeatherRow({ bracket, yours }: SkinningLeatherRowProps) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3" aria-current={yours || undefined}>
      <span className="font-medium capitalize">{levelRange([bracket.minLevel, bracket.maxLevel])}</span>
      <span className="text-sm text-muted-foreground">{skillToSkinRange(bracket.minLevel, bracket.maxLevel)}</span>
      <span className="text-sm">
        <ItemNameList items={bracket.leathers} />
      </span>
      {yours && <span className="text-xs text-muted-foreground">your range</span>}
    </li>
  );
}
