import { useLazyGetSignedLeaseByIdQuery, useCreateSignedLeaseMutation } from "@mybookkeeper/api-client/store/signedLeasesApi";
import type { MergedPlaceholder } from "@mybookkeeper/api-client/types/lease/merged-placeholder";
import { Banner, confirmDiscard, deviceDecimalSeparator, LoadingButton, PinnedBar, ScrollWithPinnedBar, useConfirmLeave, useFieldChain, useTheme, useToast, type KeyboardAwareScrollRef, useMotion, askChoice } from "@platform/mobile";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, Text, View } from "react-native";
import { PLACEHOLDER_PROBLEM_MESSAGES } from "../../constants/placeholderProblems";
import { draftMade, leaseFor, NEW_LEASE_MESSAGES as MESSAGES, PROVENANCE_CAPTIONS, usedIn } from "../../constants/newLease";
import { LEASE_HOUSE_MESSAGES } from "../../constants/leaseHouse";
import type { NewLeaseFlow } from "../../types/NewLeaseFlow";
import LeaseHouseField from "../leases/LeaseHouseField";
import { leaseConflictCode } from "../leases/leaseConflictCode";
import { useLeaseHouseChoice } from "../leases/useLeaseHouseChoice";
import { isOutOfDateForm, newLeaseFailure } from "./newLeaseFailure";
import PlaceholderField from "./PlaceholderField";
import type { PlaceholderEdits } from "@mybookkeeper/api-client/types/lease/placeholder-edits";
import { hasChanges, leaseValues, missingRequired, placeholderDisplayValue, placeholderProvenance, unreadableNumbers } from "@mybookkeeper/api-client/utils/leaseFormValues";
import { useLeaveNewLeaseFlow } from "./useLeaveNewLeaseFlow";
import { unreadableLeaseDateMessage } from "@mybookkeeper/api-client/utils/unreadableLeaseDateMessage";
import { unreadableLeaseDateKeys } from "@mybookkeeper/api-client/utils/unreadableLeaseDateKeys";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";

interface NewLeaseFormProps {
  flow: NewLeaseFlow;
  applicantId: string;
  applicantName: string;
  /** The inquiry the applicant came from, whose listing is the house to start on. */
  inquiryId: string | null;
  fields: readonly MergedPlaceholder[];
  /** Worked out when the files are made, so not asked for. */
  computed: readonly MergedPlaceholder[];
  templateNames: Readonly<Record<string, string>>;
  /** Pulls the fields again, for when a template changed after they loaded. */
  onOutOfDate: () => void;
}

export default function NewLeaseForm({ flow, applicantId, applicantName, inquiryId, fields, computed, templateNames, onOutOfDate }: NewLeaseFormProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { isAnimated } = useMotion();
  const { showToast } = useToast();
  const leaveFlow = useLeaveNewLeaseFlow();
  const [createLease, { isLoading }] = useCreateSignedLeaseMutation();
  const [getParentLease] = useLazyGetSignedLeaseByIdQuery();
  const house = useLeaseHouseChoice(inquiryId);
  const [showHouseProblem, setShowHouseProblem] = useState(false);
  const [edits, setEdits] = useState<PlaceholderEdits>({});
  const [showMissing, setShowMissing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Keys of the date fields the server couldn't read, until each is edited.
  const [unreadableDates, setUnreadableDates] = useState<string[]>([]);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [isFindingNewer, setIsFindingNewer] = useState(false);
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const isSubmitting = useRef(false);
  const scroller = useRef<KeyboardAwareScrollRef>(null);
  const fieldTops = useRef<Record<string, number>>({});
  const isDirty = hasChanges(fields, edits) || house.hasPicked;
  const missing = missingRequired(fields, edits);
  const unreadable = unreadableNumbers(fields, edits, decimalSeparator);
  const inputs = useFieldChain(fields.filter((field) => field.placeholder.input_type !== "date").map((field) => field.placeholder.key));
  const problems = fields.filter((field) => missing.includes(field) || unreadable.includes(field));

  const isBusy = isLoading || isFindingNewer;
  const needsHouse = !house.isResolving && house.propertyId === "";
  useConfirmLeave((isDirty || isBusy) && !leaveTo, (leave) => {
    if (isSubmitting.current) return;
    confirmDiscard(leave, MESSAGES);
  });

  // Leaving has to wait a render, or the guard above still refuses it.
  useEffect(() => {
    if (leaveTo) leaveFlow(leaveTo);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leaves once, when there's somewhere to go.
  }, [leaveTo]);

  function confirmReset(): void {
    askChoice(MESSAGES.resetTitle, MESSAGES.resetBody, [
      { text: MESSAGES.keepEdits, style: "cancel" },
      { text: MESSAGES.resetConfirm, style: "destructive", onPress: () => setEdits({}) },
    ]);
  }

  /** Also how a retry lands when the first try worked but its answer was lost. */
  async function openNewerLease(parentLeaseId: string): Promise<void> {
    setIsFindingNewer(true);
    const parent = await getParentLease(parentLeaseId).unwrap().catch(() => null);
    setIsFindingNewer(false);
    if (parent?.successor_lease_id) {
      showToast(MESSAGES.newerExists);
      setLeaveTo(parent.successor_lease_id);
    } else {
      setFailure(MESSAGES.newerExistsNotFound);
    }
  }

  async function submit(): Promise<void> {
    // Once it's made, a tap before the screen goes would make another.
    if (isSubmitting.current || leaveTo) return;
    Keyboard.dismiss();
    // Every problem is shown at once, so fixing them doesn't take a round each.
    if (needsHouse || problems.length > 0) {
      setShowHouseProblem(needsHouse);
      setShowMissing(problems.length > 0);
      setFailure(problems.length > 0 ? MESSAGES.needMoreAnswers : null);
      scroller.current?.scrollTo({ y: needsHouse ? 0 : (fieldTops.current[problems[0].placeholder.key] ?? 0), animated: isAnimated });
      return;
    }
    isSubmitting.current = true;
    setFailure(null);
    try {
      const created = await createLease({
        template_ids: flow.templateIds,
        applicant_id: applicantId,
        property_id: house.propertyId,
        values: leaseValues(fields, edits),
        ...(flow.parentLeaseId ? { parent_lease_id: flow.parentLeaseId } : {}),
      }).unwrap();
      showToast(draftMade(flow.templateIds.length));
      setLeaveTo(created.id);
    } catch (error) {
      if (isCancelledRequest(error)) return;
      const unreadableDateMessage = unreadableLeaseDateMessage(error, fields.map((field) => field.placeholder));
      if (flow.parentLeaseId && leaseConflictCode(error) === "SUCCESSOR_ALREADY_EXISTS") {
        await openNewerLease(flow.parentLeaseId);
      } else if (unreadableDateMessage) {
        setUnreadableDates(unreadableLeaseDateKeys(error) ?? []);
        setShowMissing(true);
        setFailure(unreadableDateMessage);
      } else if (isOutOfDateForm(error)) {
        setShowMissing(true);
        setFailure(MESSAGES.changedSince);
        onOutOfDate();
      } else {
        setFailure(newLeaseFailure(error));
      }
      // The message is at the top and the button stays at the bottom, so they may be far apart.
      scroller.current?.scrollTo({ y: 0, animated: isAnimated });
    } finally {
      isSubmitting.current = false;
    }
  }

  function fieldProblem(field: MergedPlaceholder): string | undefined {
    if (missing.includes(field)) return PLACEHOLDER_PROBLEM_MESSAGES.required;
    if (unreadableDates.includes(field.placeholder.key)) return PLACEHOLDER_PROBLEM_MESSAGES.unreadable_date;
    return unreadable.includes(field) ? PLACEHOLDER_PROBLEM_MESSAGES.not_a_number(decimalSeparator) : undefined;
  }

  function captionFor(field: MergedPlaceholder): string | null {
    const provenance = placeholderProvenance(field, edits);
    const names = field.template_ids.map((id) => templateNames[id]).filter((name): name is string => Boolean(name));
    const parts = [provenance ? PROVENANCE_CAPTIONS[provenance] : null, names.length > 1 ? usedIn(names) : null];
    return parts.filter(Boolean).join(" · ") || null;
  }

  return (
    <ScrollWithPinnedBar
      bar={
        <PinnedBar
          bottomSpacing={spacing.md}
          style={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <LoadingButton disabled={house.isResolving} isLoading={isBusy} loadingText={MESSAGES.creatingDraft} onPress={() => void submit()}>
            {MESSAGES.createDraft}
          </LoadingButton>
        </PinnedBar>
      }
      contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      ref={scroller}
      testID="new-lease-form"
    >
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
          {MESSAGES.whatGoesIn}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{leaseFor(applicantName, flow.templateIds.map((id) => templateNames[id]).filter((name): name is string => Boolean(name)))}</Text>
      </View>
      {flow.parentLeaseId ? (
        <Banner actions={[{ label: MESSAGES.seeEarlier, onPress: () => router.push(`/leases/${flow.parentLeaseId}`) }]} message={MESSAGES.followsEarlier} tone="success" />
      ) : null}
      {failure ? <Banner message={failure} /> : null}
      <LeaseHouseField
        disabled={isBusy}
        error={showHouseProblem && needsHouse ? LEASE_HOUSE_MESSAGES.required : undefined}
        isLoading={house.isResolving}
        isPrefilled={house.isPrefilled}
        onChange={(propertyId) => {
          setFailure(null);
          house.pick(propertyId);
        }}
        value={house.propertyId}
      />
      {fields.length === 0 ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{MESSAGES.nothingToFill}</Text> : null}
      {fields.map((field) => {
        const { key } = field.placeholder;
        return (
          <View
            key={key}
            onLayout={(event) => {
              fieldTops.current[key] = event.nativeEvent.layout.y;
            }}
          >
            <PlaceholderField
              caption={captionFor(field)}
              chain={inputs.field(key)}
              error={showMissing ? fieldProblem(field) : undefined}
              isDisabled={isBusy}
              onChange={(value) => {
                setFailure(null);
                setUnreadableDates((current) => current.filter((unreadable) => unreadable !== key));
                setEdits((current) => ({ ...current, [key]: value }));
              }}
              inputType={field.placeholder.input_type}
              label={field.placeholder.display_label}
              required={field.placeholder.required}
              value={placeholderDisplayValue(field, edits, decimalSeparator)}
            />
          </View>
        );
      })}
      {computed.length > 0 ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${MESSAGES.workedOut} ${computed.map((field) => field.placeholder.display_label).join(", ")}`}</Text>
      ) : null}
      {isDirty ? (
        <LoadingButton disabled={isBusy} onPress={confirmReset} variant="ghost">
          {MESSAGES.reset}
        </LoadingButton>
      ) : null}
    </ScrollWithPinnedBar>
  );
}
