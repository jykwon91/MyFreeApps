import GoldFarmPart from "@/games/wow-forever/components/gold/GoldFarmPart";
import type { FarmPart } from "@mygamingassistant/api-client/wow/types/gold/farmPart";
import { groupStrongParts } from "@mygamingassistant/api-client/wow/lib/gold/groupStrongParts";

/** A farm line's parts in order, with each run the line stresses ("26 Linen Cloth") in one medium-weight span. */
export default function GoldFarmLineParts({ parts }: { parts: readonly FarmPart[] }) {
  return (
    <>
      {groupStrongParts(parts).map((group, i) => {
        const content = group.parts.map((part, j) => <GoldFarmPart key={j} part={part} />);
        return group.isStrong ? (
          <span key={i} className="font-medium">
            {content}
          </span>
        ) : (
          <span key={i} className="contents">
            {content}
          </span>
        );
      })}
    </>
  );
}
