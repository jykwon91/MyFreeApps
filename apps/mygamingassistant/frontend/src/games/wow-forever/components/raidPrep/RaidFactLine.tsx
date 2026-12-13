import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import type { RaidFact } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";

export default function RaidFactLine({ fact }: { fact: RaidFact }) {
  return (
    <p className="text-sm">
      {fact.text} <ProvenanceBadge {...fact.proof} />
    </p>
  );
}
