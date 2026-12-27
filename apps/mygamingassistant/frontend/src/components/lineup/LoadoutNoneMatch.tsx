import { LOADOUT_NONE_MATCH } from "@/constants/loadoutMessages";

interface Props {
  onClearLoadout: () => void;
}

/** The board when the utility chips and the loadout share nothing: says so, with one click out. */
export default function LoadoutNoneMatch({ onClearLoadout }: Props) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3" role="status">
      <p className="text-sm font-medium text-center">{LOADOUT_NONE_MATCH.heading}</p>
      <p className="text-sm text-muted-foreground text-center">{LOADOUT_NONE_MATCH.body}</p>
      <button type="button" onClick={onClearLoadout} className="text-sm text-primary hover:underline">
        {LOADOUT_NONE_MATCH.clear}
      </button>
    </div>
  );
}
