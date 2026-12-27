import { JD_TEXT_MAX_LENGTH } from "@myjobhunter/api-client/constants/addApplicationForm";
import { characterCounter } from "@platform/core/utils/characterCounter";
import { FormField, LoadingButton } from "@platform/mobile";
import { ADD_APPLICATION_MESSAGES as MESSAGES, MULTILINE_MIN_HEIGHT } from "../../constants/addApplication";
import type { TextSourceFieldsProps } from "../../types/TextSourceFieldsProps";
import AiNotEnabledNotice from "../ai/AiNotEnabledNotice";
import { useAiEnabled } from "../ai/useAiEnabled";
import ReadingHint from "./ReadingHint";

/** A pasted job description, for postings a link can't be read from. */
export default function TextSourceFields({ value, error, onChange, onRead, isReading, isLongRunning }: TextSourceFieldsProps) {
  const isAiEnabled = useAiEnabled();
  return (
    <>
      <FormField
        counter={characterCounter(value.trim(), JD_TEXT_MAX_LENGTH)}
        editable={!isReading}
        error={error ?? undefined}
        hint={MESSAGES.textHint}
        inputStyle={{ minHeight: MULTILINE_MIN_HEIGHT }}
        label={MESSAGES.textLabel}
        multiline
        onChangeText={onChange}
        placeholder={MESSAGES.textPlaceholder}
        value={value}
      />
      {isAiEnabled ? null : <AiNotEnabledNotice />}
      <LoadingButton disabled={!isAiEnabled || isReading || value.trim() === "" || error !== null} isLoading={isReading} loadingText={MESSAGES.readingText} onPress={onRead}>
        {MESSAGES.autoFillFromText}
      </LoadingButton>
      {isReading ? <ReadingHint isLongRunning={isLongRunning} /> : null}
    </>
  );
}
