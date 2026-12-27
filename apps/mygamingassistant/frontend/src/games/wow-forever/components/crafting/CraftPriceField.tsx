import { useId } from "react";
import { Button } from "@platform/ui";
import { resetPriceLabel } from "@mygamingassistant/api-client/wow/crafting/autoPriceText";
import { priceFieldHelper } from "@mygamingassistant/api-client/wow/crafting/priceFieldText";
import { usePriceFieldEdit } from "@mygamingassistant/api-client/wow/hooks/usePriceFieldEdit";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { AutoPrice } from "@mygamingassistant/api-client/wow/types/autoPrice";

interface CraftPriceFieldProps {
  itemId: number;
  name: string;
  /** Your own price in copper; undefined = use the automatic one. */
  value: number | undefined;
  /** The price nobody typed (auction, else worked out); undefined = there is none. */
  auto: AutoPrice | undefined;
  /** "Auction house", "From its materials" — where `auto` came from. */
  autoSource: string;
  /** The auction prices are in, so a missing price means nobody sells it yet (not "still loading"). */
  loaded: boolean;
  onCommit: (itemId: number, copper: number | null) => void;
  /** e.g. "3 make 1 Greater Astral Essence" — under the field. */
  hint?: string;
}

/**
 * One material's price, filled in automatically (its auction price, else one
 * worked out from other prices). Typing your own overrides it; commits on
 * blur, Enter, or a pause in typing.
 */
export default function CraftPriceField({ itemId, name, value, auto, autoSource, loaded, onCommit, hint }: CraftPriceFieldProps) {
  const id = useId();
  const { text, change, settle, reset } = usePriceFieldEdit({ itemId, value, auto, onCommit });
  const helper = priceFieldHelper(text, auto, autoSource, loaded);

  return (
    <div className="flex flex-col gap-1 min-w-0">
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium break-words">
        <GameIcon icon={itemIcon(itemId)} size={16} alt="" />
        {name}
      </label>
      <input
        id={id}
        type="text"
        inputMode="text"
        autoComplete="off"
        spellCheck={false}
        value={text}
        aria-invalid={helper.invalid || undefined}
        aria-describedby={`${id}-help`}
        onChange={(e) => change(e.target.value)}
        onBlur={(e) => settle(e.target.value, true)}
        onKeyDown={(e) => {
          if (e.key === "Enter") settle(e.currentTarget.value, false);
        }}
        className="border rounded-md px-3 py-2 text-sm min-h-[44px] w-full bg-card aria-[invalid=true]:border-red-500"
      />
      <div id={`${id}-help`} className="text-xs text-muted-foreground min-h-[1rem]">
        <p className={helper.invalid ? "text-destructive" : undefined}>{helper.message}</p>
        {hint ? <p>{hint}</p> : null}
      </div>
      {value === undefined ? null : (
        <Button variant="link" className="min-h-[44px] self-start h-auto px-0 text-xs whitespace-normal text-left" onClick={reset}>
          {resetPriceLabel(auto)}
        </Button>
      )}
    </div>
  );
}
