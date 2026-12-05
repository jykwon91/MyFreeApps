import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import type { DownrankBest } from "@mygamingassistant/api-client/wow/types/downrank/downrankBest";
import Gauge from "lucide-react-native/icons/gauge";
import Zap from "lucide-react-native/icons/zap";
import DownrankBestChip from "./DownrankBestChip";

interface DownrankBestChipsProps {
  rank: number;
  best: DownrankBest;
}

/** "Most per mana" / "Most per second" on the highlighted ranks: words and a picture, never colour alone. */
export default function DownrankBestChips({ rank, best }: DownrankBestChipsProps) {
  return (
    <>
      {best.perMana === rank ? <DownrankBestChip icon={Gauge} label={DOWNRANK_COPY.mostPerManaChip} /> : null}
      {best.perSecond === rank ? <DownrankBestChip icon={Zap} label={DOWNRANK_COPY.mostPerSecondChip} /> : null}
    </>
  );
}
