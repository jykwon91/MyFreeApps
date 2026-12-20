import { Button } from "@platform/ui";
import ChecklistRow from "@/games/wow-forever/components/shared/ChecklistRow";
import GuideSection from "@/games/wow-forever/components/shared/GuideSection";
import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { GOLD_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/gold/goldConfig";
import { GOLD_DONT_DO } from "@mygamingassistant/api-client/wow/data/gold/goldTips";
import { CHECKLIST_COPY } from "@mygamingassistant/api-client/wow/data/checklists/checklistCopy";
import { useClearChecklist } from "@/games/wow-forever/hooks/useClearChecklist";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";

const IDS = GOLD_DONT_DO.map((m) => m.id);

/** Mistakes that lose gold — tick them off once you've got them. */
export default function GoldDontDoSection() {
  const checklist = useChecklist(GOLD_CHECKLIST_STORAGE_KEY);
  const { checked, toggle } = checklist;
  const doneCount = checkedCount(IDS, checked);
  const reset = useClearChecklist(checklist, IDS, CHECKLIST_COPY.reset);
  return (
    <GuideSection id="dont" title={GOLD_COPY.dont.title} intro="Tick these off as you go — your progress is saved in this browser.">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium" aria-live="polite">
          {GOLD_COPY.dont.done(doneCount, GOLD_DONT_DO.length)}
        </p>
        <Button variant="ghost" size="sm" onClick={reset} disabled={doneCount === 0}>
          {GOLD_COPY.dont.reset}
        </Button>
      </div>
      <ul className="space-y-2">
        {GOLD_DONT_DO.map((item) => (
          <ChecklistRow key={item.id} item={item} checked={checked.has(item.id)} onToggle={toggle} />
        ))}
      </ul>
    </GuideSection>
  );
}
