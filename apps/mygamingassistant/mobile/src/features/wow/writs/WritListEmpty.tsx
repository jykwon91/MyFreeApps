import { LoadingRegion } from "@platform/mobile";
import { WRITS_MESSAGES, WRITS_SKELETON_ROWS } from "../../../constants/wowWrits";
import ListEmptyWithClear from "../shared/ListEmptyWithClear";
import WritRowSkeleton from "./WritRowSkeleton";

interface WritListEmptyProps {
  /** True while the prices load and the filters (deals) can't be answered without them: the loading outline stands in. */
  isLoading: boolean;
  /** "No writs match these filters"; what to say when nothing passes. */
  message: string;
  /** What clearing would drop; null when no search or filter is on. */
  clearLabel: string | null;
  onClear: () => void;
}

/** What the list shows in place of cards: the loading outline, or "no writs match" with the button that clears what's set. */
export default function WritListEmpty({ isLoading, message, clearLabel, onClear }: WritListEmptyProps) {
  if (isLoading) {
    return (
      <LoadingRegion label={WRITS_MESSAGES.loading}>
        {Array.from({ length: WRITS_SKELETON_ROWS }, (_, index) => (
          <WritRowSkeleton key={index} />
        ))}
      </LoadingRegion>
    );
  }
  return <ListEmptyWithClear clearLabel={clearLabel} message={message} onClear={onClear} />;
}
