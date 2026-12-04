import clsx from "clsx";
import { Link } from "react-router-dom";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { WOW_CLASSES, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";

interface ClassLinkPickerProps {
  /** The page a class is under: each class links to `${basePath}/<class id>`. */
  basePath: string;
  /** The class on screen, or null on the picker page. */
  current: WowClassId | null;
  testId: string;
}

/** The nine classes as links (a new class is a new page, so Back returns to the last one). */
export default function ClassLinkPicker({ basePath, current, testId }: ClassLinkPickerProps) {
  return (
    <nav aria-label="Class" className="flex flex-wrap gap-2" data-testid={testId}>
      {WOW_CLASSES.map((c) => (
        <Link
          key={c.id}
          to={`${basePath}/${c.id}`}
          aria-current={c.id === current ? "page" : undefined}
          className={clsx(
            "inline-flex items-center gap-2 rounded-md border px-3 text-sm min-h-[44px] transition-colors",
            c.id === current && "bg-primary text-primary-foreground",
            c.id !== current && "bg-card hover:bg-muted/40",
          )}
        >
          <GameIcon icon={classIcon(c.id)} size={24} alt="" />
          {c.name}
        </Link>
      ))}
    </nav>
  );
}
