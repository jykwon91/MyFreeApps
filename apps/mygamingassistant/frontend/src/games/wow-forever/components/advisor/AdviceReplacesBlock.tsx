import clsx from "clsx";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { ADVICE_LINK_CLASS } from "@/games/wow-forever/components/advisor/adviceStyles";
import type { AdviceReplaces } from "@mygamingassistant/api-client/wow/types/advisor/adviceReplaces";
import { ADVISOR_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";

/** What the new item would take the place of, and the difference. */
export default function AdviceReplacesBlock({ replaces }: { replaces: AdviceReplaces }) {
  const { slotLabel, worn, changes, warnings } = replaces;
  return (
    <div data-testid="advice-replaces" className="space-y-1">
      <p>
        <span className="font-medium mr-2">{ADVISOR_COPY.replaces}</span>
        {worn ? <ItemNameLink itemId={worn.id} name={worn.name} withIcon className={ADVICE_LINK_CLASS} /> : ADVISOR_COPY.replacesEmptySlot(slotLabel)}
      </p>
      {worn && changes === null ? <p>{ADVISOR_COPY.replacesStatsUnknown}</p> : null}
      {changes?.length === 0 && worn ? <p>{ADVISOR_COPY.replacesSameStats}</p> : null}
      {changes && changes.length > 0 ? (
        <ul className="flex flex-wrap gap-x-3">
          {changes.map((change) => (
            <li key={change.text} className={clsx(change.better ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400")}>
              {change.text}
            </li>
          ))}
        </ul>
      ) : null}
      {warnings.map((warning) => (
        <p key={warning} className="text-amber-700 dark:text-amber-300">
          {warning}
        </p>
      ))}
    </div>
  );
}
