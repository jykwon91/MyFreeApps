import { ADVISOR_UPLOAD_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { hasKeptFiles } from "@mygamingassistant/api-client/wow/lib/advisor/hasKeptFiles";
import type { AdvisorUploads } from "@mygamingassistant/api-client/wow/types/advisor/advisorUploads";
import { Banner, LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { ADVISOR_MESSAGES, ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import AdvisorHowTo from "./AdvisorHowTo";
import AdvisorReading from "./AdvisorReading";
import { useImportAdvisorFiles } from "./useImportAdvisorFiles";

interface AdvisorUploadProps {
  /** "Test Character": whose bags to read from the file. */
  fullName: string;
  /** Whether the how-to opens by itself: the screen opened with no files kept. */
  isFirstTime: boolean;
  /** Told when files were added or forgotten: what the advice says may have changed. */
  onChanged: () => void;
}

type Notice = "added" | "addedSome" | "forgotten" | "restored" | null;

/** The game's two files with what Blizzard doesn't send: bags, bank and craft cooldowns. Read on this phone; never sent. */
export default function AdvisorUpload({ fullName, isFirstTime, onChanged }: AdvisorUploadProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { uploads, phase, problem, pick, forget, restore } = useImportAdvisorFiles(fullName);
  const [notice, setNotice] = useState<Notice>(null);
  /** What was kept before "Forget my files", until the banner is dismissed or a new import starts. */
  const [undo, setUndo] = useState<AdvisorUploads | null>(null);
  const hasFiles = hasKeptFiles(uploads, fullName);
  const isBusy = phase !== "idle";
  useAnnouncement(phase === "reading" ? ADVISOR_MESSAGES.readingAnnouncement : undefined, "polite");
  const body = { fontSize: fontSize.md, color: colors.foreground };

  async function choose() {
    setNotice(null);
    setUndo(null);
    const outcome = await pick();
    if (outcome.kind !== "saved") return;
    setNotice(outcome.skipped ? "addedSome" : "added");
    onChanged();
  }

  function undoForget() {
    if (!undo) return;
    restore(undo);
    setUndo(null);
    setNotice("restored");
    onChanged();
  }

  function dismissForgotten() {
    setUndo(null);
    setNotice(null);
  }

  return (
    <View
      style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={ADVISOR_TEST_IDS.upload}
    >
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {ADVISOR_UPLOAD_COPY.title}
      </Text>
      <Text style={body}>{hasFiles ? ADVISOR_MESSAGES.keptFiles : ADVISOR_MESSAGES.noFilesYet}</Text>
      <AdvisorHowTo defaultOpen={isFirstTime} />
      {phase === "reading" ? <AdvisorReading /> : null}
      <LoadingButton isLoading={isBusy} loadingText={phase === "reading" ? ADVISOR_MESSAGES.readingFiles : undefined} onPress={choose}>
        {hasFiles ? ADVISOR_MESSAGES.chooseAgain : ADVISOR_MESSAGES.choose}
      </LoadingButton>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ADVISOR_UPLOAD_COPY.stays}</Text>
      {problem ? (
        <View testID={ADVISOR_TEST_IDS.problem}>
          <Banner message={problem} />
        </View>
      ) : null}
      {notice === "added" && !isBusy ? <Banner message={ADVISOR_MESSAGES.added} tone="success" /> : null}
      {notice === "addedSome" && !isBusy ? <Banner message={ADVISOR_MESSAGES.addedSome} tone="success" /> : null}
      {notice === "forgotten" && undo ? (
        <Banner
          actions={[
            { label: ADVISOR_MESSAGES.undo, onPress: undoForget },
            { label: ADVISOR_MESSAGES.dismiss, onPress: dismissForgotten },
          ]}
          message={ADVISOR_MESSAGES.forgotten}
          tone="info"
        />
      ) : null}
      {notice === "restored" ? <Banner message={ADVISOR_MESSAGES.restored} tone="success" /> : null}
      {hasFiles ? (
        <LoadingButton
          disabled={isBusy}
          onPress={() => {
            setUndo(forget());
            setNotice("forgotten");
            onChanged();
          }}
          variant="secondary"
        >
          {ADVISOR_UPLOAD_COPY.forget}
        </LoadingButton>
      ) : null}
    </View>
  );
}
