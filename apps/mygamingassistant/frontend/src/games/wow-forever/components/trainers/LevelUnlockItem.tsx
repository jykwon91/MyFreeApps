import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { unlockTags } from "@mygamingassistant/api-client/wow/lib/trainers/unlockTags";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { LevelUnlock } from "@mygamingassistant/api-client/wow/types/trainers/levelUnlock";

const TAG = "rounded border px-1.5 py-0.5 text-xs text-muted-foreground";

/** "Fireball (Rank 3)" with how you learn it when it isn't the trainer, and who can (or which demon). */
export default function LevelUnlockItem({ unlock }: { unlock: LevelUnlock }) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="inline-flex items-center gap-2">
        <GameIcon icon={fileIcon(unlock.icon)} size={24} alt="" />
        <span className="font-medium">{unlock.name}</span>
        {unlock.rank ? <span className="-ml-1 text-muted-foreground">({unlock.rank})</span> : null}
      </span>
      {unlockTags(unlock).map((tag) => (
        <span key={tag} className={TAG}>{tag}</span>
      ))}
    </li>
  );
}
