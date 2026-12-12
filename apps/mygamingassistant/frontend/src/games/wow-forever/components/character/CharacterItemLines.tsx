import clsx from "clsx";
import { CHARACTER_BONUS_TEXT } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import type { CharacterItemDetailKind } from "@mygamingassistant/api-client/wow/types/character/characterItemDetailKind";
import type { CharacterItemDetailLine } from "@mygamingassistant/api-client/wow/types/character/characterItemDetailLine";

const GOLD_LINE = "text-amber-700 dark:text-amber-300";

const LINE_CLASSES: Readonly<Record<CharacterItemDetailKind, string>> = {
  plain: "",
  bonus: CHARACTER_BONUS_TEXT,
  highlight: GOLD_LINE,
  muted: "text-muted-foreground",
  flavour: clsx("italic", GOLD_LINE),
};

/** Lines of an item's tooltip, one under the other; an aside sits at the other end of its line. */
export default function CharacterItemLines({ lines, testId }: { lines: readonly CharacterItemDetailLine[]; testId: string }) {
  return (
    <div className="space-y-0.5 text-sm" data-testid={testId}>
      {lines.map((line) => (
        <p key={line.key} className={clsx("flex justify-between gap-3", LINE_CLASSES[line.kind])}>
          <span>{line.text}</span>
          {line.aside ? <span className="shrink-0">{line.aside}</span> : null}
        </p>
      ))}
    </div>
  );
}
