import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

interface ClassicTaggedProps {
  text: string;
  /** What the "Classic data" tag says about it. */
  detail: string;
  testId?: string;
}

/** Words only Classic vouches for, with their "Classic data" tag. */
export default function ClassicTagged({ text, detail, testId }: ClassicTaggedProps) {
  return (
    <span className="inline-flex items-center gap-1" data-testid={testId}>
      {text}
      <ProvenanceBadge provenance={PROVENANCE.classic} detail={detail} />
    </span>
  );
}
