import { LoadingButton, askChoice, useTheme, useToast } from "@platform/mobile";
import { Text, View } from "react-native";
import { OUTBOX_COPY } from "../../constants/outbox";
import { TEST_IDS } from "../../constants/testIds";
import type { WaitingItem } from "../../types/WaitingItem";
import PlaceName from "../places/PlaceName";
import { useOutbox } from "../outbox/useOutbox";

interface WaitingRowProps {
  item: WaitingItem;
}

function detailOf(item: WaitingItem): string {
  if (item.status === "failed") return OUTBOX_COPY.couldntSync;
  if (item.status === "sending") return OUTBOX_COPY.sending;
  return OUTBOX_COPY.savedOnPhone;
}

/** One visit (or a dish or photo) still on the phone: what it is, where it stands, and, once the server has refused it, Try again and Delete. */
export default function WaitingRow({ item }: WaitingRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { retry, discard } = useOutbox();
  const { showToast } = useToast();
  const nameStyle = { color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" } as const;
  const extras = OUTBOX_COPY.visitDetail(item.dishes, item.photos);

  async function tryAgain(): Promise<void> {
    try {
      await retry(item.clientIds);
    } catch {
      showToast(OUTBOX_COPY.retryFailed, "error");
    }
  }

  function confirmDelete(): void {
    askChoice(OUTBOX_COPY.deleteTitle, OUTBOX_COPY.deleteBody, [
      { text: OUTBOX_COPY.cancel, style: "cancel" },
      {
        text: OUTBOX_COPY.delete,
        style: "destructive",
        onPress: () => void discard(item.clientIds).catch(() => showToast(OUTBOX_COPY.deleteFailed, "error")),
      },
    ]);
  }

  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: item.status === "failed" ? colors.destructiveText : colors.border }} testID={TEST_IDS.waitingRow(item.key)}>
      {item.title === null ? <PlaceName placeRef={item.place} style={nameStyle} /> : <Text style={nameStyle}>{item.title}</Text>}
      <Text style={{ color: item.status === "failed" ? colors.destructiveText : colors.mutedForeground, fontSize: fontSize.sm }}>
        {[detailOf(item), extras].filter((part) => part !== "").join(" · ")}
      </Text>
      {item.status === "failed" ? (
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <LoadingButton onPress={tryAgain} testID={TEST_IDS.retryRow(item.key)} variant="secondary">
              {OUTBOX_COPY.tryAgain}
            </LoadingButton>
          </View>
          <View style={{ flex: 1 }}>
            <LoadingButton onPress={confirmDelete} testID={TEST_IDS.discardRow(item.key)} variant="destructive">
              {OUTBOX_COPY.delete}
            </LoadingButton>
          </View>
        </View>
      ) : null}
    </View>
  );
}
