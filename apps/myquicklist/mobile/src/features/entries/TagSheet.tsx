import { OptionSheet, type SheetOption } from "@platform/mobile";
import { CONSUME_TAG_LABELS, CONSUME_TAG_ORDER } from "@myquicklist/api-client/constants/consumeTag";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";
import { NO_TAG_VALUE } from "../../constants/tagSheet";
import type { TagChoice } from "../../types/TagChoice";
import { tagChoiceOf, tagOfChoice } from "../../utils/tagChoice";

const OPTIONS: readonly SheetOption<TagChoice>[] = [
  ...CONSUME_TAG_ORDER.map((tag) => ({ value: tag, label: CONSUME_TAG_LABELS[tag] })),
  { value: NO_TAG_VALUE, label: ENTRY_COPY.noTag },
];

interface TagSheetProps {
  isOpen: boolean;
  tag: ConsumeTag | null;
  onChange: (tag: ConsumeTag | null) => void;
  onClose: () => void;
  /** After it has finished closing, such as to put the keyboard back. */
  onClosed?: () => void;
}

/** What a note on a watch-and-listen list is: Movie, Show, Podcast, Other, or none. */
export default function TagSheet({ isOpen, tag, onChange, onClose, onClosed }: TagSheetProps) {
  return (
    <OptionSheet
      isOpen={isOpen}
      onClose={onClose}
      onClosed={onClosed}
      onSelect={(choice) => {
        onClose();
        onChange(tagOfChoice(choice));
      }}
      options={OPTIONS}
      title={ENTRY_COPY.tagMenuLabel}
      value={tagChoiceOf(tag)}
    />
  );
}
