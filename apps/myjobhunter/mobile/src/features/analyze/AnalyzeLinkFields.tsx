import { JOB_URL_MAX_LENGTH } from "@myjobhunter/api-client/constants/addApplicationForm";
import { characterCounter } from "@platform/core/utils/characterCounter";
import { FIELD_PRESETS, FormField, LoadingButton } from "@platform/mobile";
import { ANALYZE_MESSAGES as MESSAGES } from "../../constants/analyze";
import type { AnalyzeLinkFieldsProps } from "../../types/AnalyzeLinkFieldsProps";
import AiNotEnabledNotice from "../ai/AiNotEnabledNotice";
import { useAiEnabled } from "../ai/useAiEnabled";

/** A job-posting link to analyze, typed or pasted. Pasting analyzes it straight away, as on the website. */
export default function AnalyzeLinkFields({ value, onChange, onAnalyze, onPaste }: AnalyzeLinkFieldsProps) {
  const isAiEnabled = useAiEnabled();
  return (
    <>
      <FormField
        {...FIELD_PRESETS.url}
        counter={characterCounter(value.trim(), JOB_URL_MAX_LENGTH)}
        hint={MESSAGES.linkHint}
        label={MESSAGES.linkLabel}
        onChangeText={onChange}
        onSubmitEditing={() => {
          if (isAiEnabled) void onAnalyze();
        }}
        placeholder={MESSAGES.linkPlaceholder}
        returnKeyType="go"
        value={value}
      />
      {isAiEnabled ? null : <AiNotEnabledNotice />}
      <LoadingButton disabled={!isAiEnabled} onPress={onPaste} variant="secondary">
        {MESSAGES.pasteLink}
      </LoadingButton>
      <LoadingButton disabled={!isAiEnabled || value.trim() === ""} loadingText={MESSAGES.analyzing} onPress={onAnalyze}>
        {MESSAGES.analyze}
      </LoadingButton>
    </>
  );
}
