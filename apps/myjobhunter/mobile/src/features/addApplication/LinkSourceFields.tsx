import { JOB_URL_MAX_LENGTH } from "@myjobhunter/api-client/constants/addApplicationForm";
import { characterCount } from "@platform/core/utils/characterCount";
import { FIELD_PRESETS, FormField, LoadingButton } from "@platform/mobile";
import { ADD_APPLICATION_MESSAGES as MESSAGES } from "../../constants/addApplication";
import type { LinkSourceFieldsProps } from "../../types/LinkSourceFieldsProps";
import AiNotEnabledNotice from "../ai/AiNotEnabledNotice";
import { useAiEnabled } from "../ai/useAiEnabled";
import ReadingHint from "./ReadingHint";

/** A job-posting link to read, typed or pasted. Pasting reads it straight away, as on the website. */
export default function LinkSourceFields({ value, onChange, onRead, onPaste, isReading, disabled, isLongRunning }: LinkSourceFieldsProps) {
  const isAiEnabled = useAiEnabled();
  const locked = isReading || disabled || !isAiEnabled;
  return (
    <>
      <FormField
        {...FIELD_PRESETS.url}
        counter={characterCount(value.trim(), JOB_URL_MAX_LENGTH)}
        editable={!(isReading || disabled)}
        hint={MESSAGES.linkHint}
        label={MESSAGES.linkLabel}
        onChangeText={onChange}
        onSubmitEditing={() => {
          if (isAiEnabled) void onRead();
        }}
        placeholder={MESSAGES.linkPlaceholder}
        returnKeyType="go"
        value={value}
      />
      {isAiEnabled ? null : <AiNotEnabledNotice />}
      <LoadingButton disabled={locked} onPress={onPaste} variant="secondary">
        {MESSAGES.pasteLink}
      </LoadingButton>
      <LoadingButton disabled={locked || value.trim() === ""} isLoading={isReading} loadingText={MESSAGES.readingLink} onPress={onRead}>
        {MESSAGES.autoFill}
      </LoadingButton>
      {isReading ? <ReadingHint isLongRunning={isLongRunning} /> : null}
    </>
  );
}
