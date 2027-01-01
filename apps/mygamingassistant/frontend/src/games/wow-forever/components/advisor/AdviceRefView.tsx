import { Link } from "react-router-dom";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import RecipeRef from "@/games/wow-forever/components/recipes/RecipeRef";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { ADVICE_LINK_CLASS } from "@/games/wow-forever/components/advisor/adviceStyles";
import { WOW_ICONS } from "@mygamingassistant/api-client/wow/data/icons/wowIconData";
import { adviceWowIcon } from "@mygamingassistant/api-client/wow/lib/advisor/adviceWowIcon";
import type { AdviceRef } from "@mygamingassistant/api-client/wow/types/advisor/adviceRef";

/** A named item, quest or recipe with its icon, how many, and a note. */
export default function AdviceRefView({ advice }: { advice: AdviceRef }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 mr-3" data-testid="advice-ref">
      {advice.kind === "item" ? <ItemNameLink itemId={advice.id} name={advice.name} withIcon className={ADVICE_LINK_CLASS} /> : null}
      {advice.kind === "quest" ? (
        <Link to={`/wow-forever/quests/${advice.id}`} className={ADVICE_LINK_CLASS}>
          <GameIcon icon={advice.icon === null ? null : adviceWowIcon(advice.icon, WOW_ICONS)} kind="quest" size={16} alt="" className="mr-1.5" />
          {advice.name}
        </Link>
      ) : null}
      {advice.kind === "recipe" ? (
        <RecipeRef profession={advice.profession} spell={advice.spell} name={advice.name} iconSize={16} className={`${ADVICE_LINK_CLASS} gap-1.5`} />
      ) : null}
      {advice.count !== undefined ? <span>x{advice.count}</span> : null}
      {advice.note ? <span className="text-muted-foreground">({advice.note})</span> : null}
    </span>
  );
}
