import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import { itemHeaderLine } from "@mygamingassistant/api-client/wow/lib/itemPages/itemHeaderLine";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";

interface ItemPageHeaderProps {
  item: ClientItem;
  backTo: string;
  backLabel: string;
}

/** Back, the icon, the name in its quality colour, and "Epic · Trinket · item level 58 · requires level 52". */
export default function ItemPageHeader({ item, backTo, backLabel }: ItemPageHeaderProps) {
  return (
    <header className="flex items-start gap-3">
      <Link
        to={backTo}
        className="p-2 rounded-md hover:bg-muted/40 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
        aria-label={backLabel}
      >
        <ArrowLeft className="h-5 w-5" />
      </Link>
      <GameIcon icon={itemIcon(item.id)} size={48} alt="" className="shrink-0" />
      <div className="min-w-0 space-y-1">
        <h1 className={`text-2xl font-semibold break-words ${QUALITY_TEXT_CLASSES[item.quality]}`}>{item.name}</h1>
        <p className="text-sm text-muted-foreground">{itemHeaderLine(item)}</p>
      </div>
    </header>
  );
}
