import type { Document } from "@mybookkeeper/api-client/types/document/document";
import { downloadFailureMessage, LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Image, Text } from "react-native";
import { API_BASE_URL } from "../../constants/api";
import { openDocumentFile } from "./openDocumentFile";
import { useFileRequestHeaders } from "./useFileRequestHeaders";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";

interface DocumentFileViewProps {
  document: Document;
  /** Gets a current token first, since this screen may have been open for a while. */
  refreshDocument: () => Promise<unknown>;
  onError: (message: string) => void;
}

export default function DocumentFileView({ document, refreshDocument, onError }: DocumentFileViewProps) {
  const { colors, radius, fontSize } = useTheme();
  const headers = useFileRequestHeaders();
  const [imageFailed, setImageFailed] = useState(false);
  const [imageAttempt, setImageAttempt] = useState(0);
  const url = `${API_BASE_URL}/documents/${document.id}/download`;
  const mimeType = document.file_mime_type ?? "";

  async function openFile(): Promise<void> {
    try {
      await refreshDocument();
      await openDocumentFile(url, document.id, mimeType, headers());
    } catch (error) {
      if (isCancelledRequest(error)) return;
      onError(downloadFailureMessage(error, "I couldn't open that file. Want to try again?"));
    }
  }

  /** The image's request skips the API client, so its sign-in may have expired: renew and retry once. */
  async function retryImage(): Promise<void> {
    if (imageAttempt > 0) {
      setImageFailed(true);
      return;
    }
    try {
      await refreshDocument();
      setImageAttempt(1);
    } catch {
      setImageFailed(true);
    }
  }

  if (mimeType.startsWith("image/") && !imageFailed) {
    return (
      <Image
        accessibilityLabel={`Photo of ${document.file_name ?? "this document"}`}
        accessibilityRole="image"
        accessible
        key={imageAttempt}
        onError={() => void retryImage()}
        resizeMode="contain"
        source={{ uri: url, headers: headers() }}
        style={{ width: "100%", aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.muted }}
      />
    );
  }
  if (!mimeType && document.source === "email") {
    return (
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        The original email isn't saved, but what I pulled from it is in your transactions.
      </Text>
    );
  }
  if (!mimeType && !document.file_name) {
    return <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>No file was saved for this document.</Text>;
  }
  // Anything the screen can't draw itself (a PDF, Word or Excel file, a photo the phone couldn't render)
  // goes to the phone's own viewer through the share sheet.
  return (
    <LoadingButton loadingText="Opening…" onPress={openFile} variant="secondary">
      {openLabel(mimeType)}
    </LoadingButton>
  );
}

function openLabel(mimeType: string): string {
  if (mimeType === "application/pdf") return "Open PDF";
  return mimeType.startsWith("image/") ? "Open photo" : "Open file";
}
