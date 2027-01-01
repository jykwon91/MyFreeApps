import LearnerBubble from "@/features/session/LearnerBubble";
import TutorBubble from "@/features/session/TutorBubble";
import CorrectionList from "@/features/session/CorrectionList";
import type { TutorTurn } from "@mylanguagetutor/api-client/types/tutor/tutor-turn";

interface PastTurnProps {
  turn: TutorTurn;
  languageName: string;
}

const NO_REPLAY = () => undefined;

/** One saved exchange, read-only: replay and retry belong to a live conversation. */
export default function PastTurn({ turn, languageName }: PastTurnProps) {
  const cutOff = turn.status !== "complete";
  return (
    <li className="space-y-2">
      <LearnerBubble text={turn.learner_text} />
      {turn.reply_text && (
        <TutorBubble
          text={turn.reply_text}
          translation={turn.translation_text}
          partial={cutOff}
          canSpeak={false}
          canReplay={false}
          onReplay={NO_REPLAY}
          onReplaySlow={NO_REPLAY}
        />
      )}
      {!cutOff && <CorrectionList corrections={turn.corrections?.items ?? []} languageName={languageName} />}
    </li>
  );
}
