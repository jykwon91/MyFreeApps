import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import {
  useDeleteDocumentMutation,
  useGetDocumentQuery,
  useReExtractDocumentMutation,
} from "@mybookkeeper/api-client/store/documentsApi";
import { EmptyState, LoadingButton, LoadingRegion, Skeleton, StaleDataBanner, Toast, useAnnouncement, useRefresh, useTheme, goBackOr, askChoice } from "@platform/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { DOCUMENT_ACTION_MESSAGES, DOCUMENT_LIST_MESSAGES, deleteDocumentsBody, STILL_READING_MESSAGE } from "../../constants/documents";
import { hasAiPermission } from "../aiPermission/aiPermission";
import { useCanWrite } from "../workspace/useCanWrite";
import { documentActionFailureMessage } from "./documentActionFailureMessage";
import { documentName, documentStatusLine, documentTypeLabel, isActionable, isBeingRead, isDeleted } from "./documentDisplay";
import DocumentFileView from "./DocumentFileView";
import DocumentReferenceChip from "./DocumentReferenceChip";
import ReferenceOnlyButton from "./ReferenceOnlyButton";
import DocumentStatusChip from "./DocumentStatusChip";
import { useProcessingPoll } from "./useProcessingPoll";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";

export default function DocumentDetailScreen({ id }: { id: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const canWrite = useCanWrite();
  const [message, setMessage] = useState<string | null>(null);
  const { data: known } = useGetDocumentQuery(id);
  const { pollingInterval, gaveUp } = useProcessingPoll(known ? isBeingRead(known) : false);
  const { data: document, error, isLoading, refetch } = useGetDocumentQuery(id, { pollingInterval, skipPollingIfUnfocused: true });
  const { refreshControl } = useRefresh(refetch, error);
  useAnnouncement(document ? (documentStatusLine(document) ?? undefined) : undefined);
  const [deleteDocument, { isLoading: isDeleting }] = useDeleteDocumentMutation();
  const [reExtract, { isLoading: isReExtracting }] = useReExtractDocumentMutation();

  if (isLoading) {
    return (
      <LoadingRegion label={DOCUMENT_LIST_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="document-skeleton">
        <Skeleton height={28} />
        <Skeleton height={320} />
      </LoadingRegion>
    );
  }
  if (error && !document) {
    const isGone = "status" in error && error.status === 404;
    return (
      <EmptyState
        action={isGone ? { label: "Back", onPress: () => goBackOr("/") } : { label: "Try again", onPress: () => refetch() }}
        body={isGone ? "It may have been deleted." : "Want me to try again?"}
        heading={isGone ? "I can't find that document." : "I couldn't load that document."}
      />
    );
  }
  if (!document) return null;

  const name = documentName(document);
  const statusLine = documentStatusLine(document);

  async function tryReadingAgain(): Promise<void> {
    if (!hasAiPermission()) {
      router.push("/ai-permission");
      return;
    }
    try {
      await reExtract(id).unwrap();
    } catch (error) {
      if (isCancelledRequest(error)) return;
      setMessage(documentActionFailureMessage(error, DOCUMENT_ACTION_MESSAGES.readAgainFailed, DOCUMENT_ACTION_MESSAGES.readAgainUnsure));
    }
  }

  function confirmDelete(): void {
    askChoice(`Delete ${name}?`, deleteDocumentsBody(1), [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void remove() },
    ]);
  }

  async function remove(): Promise<void> {
    try {
      await deleteDocument(id).unwrap();
      goBackOr("/");
    } catch (error) {
      if (isCancelledRequest(error)) return;
      setMessage(documentActionFailureMessage(error, DOCUMENT_ACTION_MESSAGES.deleteFailed, DOCUMENT_ACTION_MESSAGES.deleteUnsure));
      // Already gone is the outcome the user wanted: the screen has nothing left to show.
      if (httpStatus(error) === 404) goBackOr("/");
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }} contentInsetAdjustmentBehavior="automatic" refreshControl={refreshControl} testID="document-detail">
        <StaleDataBanner isShown={Boolean(error)} />
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
            {name}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <DocumentStatusChip document={document} />
            {document.is_escrow_paid ? <DocumentReferenceChip /> : null}
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
              {documentTypeLabel(document)} · {new Date(document.created_at).toLocaleDateString()}
            </Text>
          </View>
          {statusLine ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{statusLine}</Text> : null}
          {gaveUp ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{STILL_READING_MESSAGE}</Text> : null}
          {document.status === "failed" && document.error_message ? (
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{document.error_message}</Text>
          ) : null}
        </View>
        {isDeleted(document) ? (
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{DOCUMENT_LIST_MESSAGES.deletedFileNote}</Text>
        ) : (
          <DocumentFileView document={document} onError={setMessage} refreshDocument={() => refetch().unwrap()} />
        )}
        {canWrite && !isDeleted(document) ? (
          <View style={{ gap: spacing.sm }}>
            {document.status === "failed" ? (
              <LoadingButton isLoading={isReExtracting} loadingText="Starting over…" onPress={tryReadingAgain}>
                Try reading it again
              </LoadingButton>
            ) : null}
            {isActionable(document) ? <ReferenceOnlyButton document={document} /> : null}
            {isActionable(document) ? (
            <LoadingButton isLoading={isDeleting} loadingText="Deleting…" onPress={confirmDelete} variant="destructive">
              Delete
            </LoadingButton>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      {message ? <Toast message={message} onDismiss={() => setMessage(null)} style={{ margin: spacing.lg }} variant="error" /> : null}
    </View>
  );
}
