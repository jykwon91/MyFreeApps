import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { tipsForLevel } from "@mygamingassistant/api-client/wow/data/gold/goldTips";
import { GOLD_MESSAGES, GOLD_MORE_SUMMARY_TITLES, GOLD_TEST_IDS } from "../../../constants/wowGold";
import FoldingSection from "../shared/FoldingSection";
import SectionCard from "../shared/SectionCard";
import GoldTipList from "./GoldTipList";

/** The routine for your level: three steps first, then the rest folded away. */
export default function GoldPlanSection({ level }: { level: number | null }) {
  const band = tipsForLevel(level);
  const more = GOLD_COPY.plan.more(band.more.length, band.label);
  const titles = band.more.slice(0, GOLD_MORE_SUMMARY_TITLES).map((tip) => tip.title);
  return (
    <SectionCard title={GOLD_COPY.plan.title(band.label)}>
      <GoldTipList isNumbered tips={band.top} />
      <FoldingSection
        actionLabel={more}
        summary={GOLD_MESSAGES.moreSummary(titles, band.more.length - titles.length)}
        testID={GOLD_TEST_IDS.planMore}
        title={more}
      >
        <GoldTipList tips={band.more} />
      </FoldingSection>
    </SectionCard>
  );
}
