import { PLACE_ADDRESS_MAX_LENGTH, PLACE_CUISINE_MAX_LENGTH, PLACE_NAME_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";
import { characterCount } from "@platform/core/utils/characterCount";
import { FormField, LoadingButton, useFieldChain, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { MANUAL_PLACE_COPY } from "../../constants/logVisit";
import { TEST_IDS } from "../../constants/testIds";
import type { ManualPlaceInput } from "../../utils/placeCandidateRequest";
import { singleLine } from "../../utils/controlCharacters";

interface ManualPlaceFormProps {
  onSubmit: (input: ManualPlaceInput) => void;
  onCancel: () => void;
}

/** A place OpenStreetMap doesn't have. Only the name is needed. Every field shows its count from the start. */
export default function ManualPlaceForm({ onSubmit, onCancel }: ManualPlaceFormProps) {
  const { spacing } = useTheme();
  const [input, setInput] = useState<ManualPlaceInput>({ name: "", address: "", cuisine: "" });
  const [showsError, setShowsError] = useState(false);
  const isNameMissing = singleLine(input.name) === "";

  function submit(): void {
    if (isNameMissing) {
      setShowsError(true);
      return;
    }
    onSubmit(input);
  }

  const chain = useFieldChain(["name", "address", "cuisine"], { onLast: submit, lastReturnKey: "done" });

  return (
    <View style={{ gap: spacing.md }}>
      <FormField
        autoCapitalize="words"
        counter={characterCount(input.name, PLACE_NAME_MAX_LENGTH)}
        error={showsError && isNameMissing ? MANUAL_PLACE_COPY.nameRequired : undefined}
        label={MANUAL_PLACE_COPY.nameLabel}
        maxLength={PLACE_NAME_MAX_LENGTH}
        onChangeText={(name) => setInput((current) => ({ ...current, name }))}
        required
        {...chain.field("name")}
        testID={TEST_IDS.manualName}
        value={input.name}
      />
      <FormField
        counter={characterCount(input.address, PLACE_ADDRESS_MAX_LENGTH)}
        label={MANUAL_PLACE_COPY.addressLabel}
        maxLength={PLACE_ADDRESS_MAX_LENGTH}
        onChangeText={(address) => setInput((current) => ({ ...current, address }))}
        {...chain.field("address")}
        testID={TEST_IDS.manualAddress}
        value={input.address}
      />
      <FormField
        counter={characterCount(input.cuisine, PLACE_CUISINE_MAX_LENGTH)}
        label={MANUAL_PLACE_COPY.cuisineLabel}
        maxLength={PLACE_CUISINE_MAX_LENGTH}
        onChangeText={(cuisine) => setInput((current) => ({ ...current, cuisine }))}
        {...chain.field("cuisine")}
        testID={TEST_IDS.manualCuisine}
        value={input.cuisine}
      />
      <LoadingButton onPress={submit} testID={TEST_IDS.manualUse}>
        {MANUAL_PLACE_COPY.use}
      </LoadingButton>
      <LoadingButton onPress={onCancel} variant="secondary">
        {MANUAL_PLACE_COPY.cancel}
      </LoadingButton>
    </View>
  );
}
