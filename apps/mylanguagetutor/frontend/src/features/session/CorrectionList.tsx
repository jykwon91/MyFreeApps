import CorrectionCard from "@/features/session/CorrectionCard";
import type { CorrectionItem } from "@mylanguagetutor/api-client/types/tutor/correction-item";
import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";

interface CorrectionListProps {
  corrections: CorrectionItem[];
  languageName: string;
  /** The turn the corrections belong to; without it they can't be reported. */
  turnId?: string | null;
}

/** The corrections for one learner turn; renders nothing when there are none. */
export default function CorrectionList({ corrections, languageName, turnId }: CorrectionListProps) {
  if (corrections.length === 0) return null;
  return (
    <ul className="space-y-2" aria-label={PRACTICE_COPY.suggestionsLabel}>
      {corrections.map((correction, index) => (
        <CorrectionCard
          key={`${correction.error_span}-${index}`}
          correction={correction}
          languageName={languageName}
          turnId={turnId}
          index={index}
        />
      ))}
    </ul>
  );
}
