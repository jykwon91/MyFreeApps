import { DOCUMENT_TITLE_MAX_LENGTH } from "@myjobhunter/api-client/constants/documentFieldLimits";
import { DOCUMENT_KIND_OPTIONS } from "@myjobhunter/api-client/constants/documentKindOptions";
import { DOCUMENT_UPLOAD_MIME_TYPES } from "@myjobhunter/api-client/constants/documentUploadLimits";
import { useUploadDocumentMutation } from "@myjobhunter/api-client/store/documentsApi";
import type { DocumentKind } from "@myjobhunter/api-client/types/document/document-kind";
import { characterCounter } from "@platform/core/utils/characterCounter";
import { documentUploadProblem } from "@myjobhunter/api-client/utils/documentUploadProblem";
import { fillDocumentUploadForm } from "@myjobhunter/api-client/utils/fillDocumentUploadForm";
import { tooLongProblem } from "@platform/core/utils/tooLongProblem";
import { formatFileSize } from "@platform/core/utils/fileSize";
import { ChoiceGroup, FieldError, FieldLabel, filePart, FormField, FormSheet, LoadingButton, releasePickedFile, requiredFieldLabel, useFieldChain, useTheme, useToast, type FileForUpload } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { DOCUMENT_MESSAGES as MESSAGES } from "../../constants/documents";
import { documentUploadFailure } from "../../lib/documentUploadFailure";
import { pickDocumentFile } from "../../lib/pickDocumentFile";
import type { DocumentUploadSheetProps } from "../../types/DocumentUploadSheetProps";
import SheetButtons from "../../components/forms/SheetButtons";

/** The website's file upload: a PDF, DOCX or TXT up to 25 MB, with a title and type, linked to the application when given. */
export default function DocumentUploadSheet({ applicationId, onClose }: DocumentUploadSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const [uploadDocument, { isLoading: isUploading }] = useUploadDocumentMutation();
  const [file, setFile] = useState<FileForUpload | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DocumentKind>("cover_letter");
  const [isPicking, setIsPicking] = useState(false);
  const [hasTried, setHasTried] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const isBusy = isUploading || isPicking;
  const titleTooLong = tooLongProblem(title.trim(), DOCUMENT_TITLE_MAX_LENGTH);
  const titleError = hasTried && title.trim() === "" ? MESSAGES.titleRequired : titleTooLong;
  const fields = useFieldChain(["title"], { onLast: upload, isLastBlocked: isBusy, lastReturnKey: "done" });
  const fileError = hasTried && !file ? MESSAGES.fileRequired : undefined;

  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  // The chosen file is let go of when another replaces it, and when the sheet goes, sent or not.
  useEffect(() => {
    if (!file) return undefined;
    return () => releasePickedFile(file.uri);
  }, [file]);

  async function choose(): Promise<void> {
    setIsPicking(true);
    try {
      const picked = await pickDocumentFile(DOCUMENT_UPLOAD_MIME_TYPES);
      // Backing out of the picker keeps whatever was chosen before.
      if (!picked) return;
      // The sheet went while the picker was up, so nothing else would let go of this one.
      if (!isMounted.current) {
        releasePickedFile(picked.uri);
        return;
      }
      const problem = documentUploadProblem(picked);
      if (problem) {
        releasePickedFile(picked.uri);
        setFailure(documentUploadFailure(problem));
        return;
      }
      setFailure(null);
      setFile(picked);
    } catch {
      setFailure(MESSAGES.couldntPick);
    } finally {
      setIsPicking(false);
    }
  }

  async function upload(): Promise<void> {
    setHasTried(true);
    if (!file || title.trim() === "" || titleTooLong) return;
    setFailure(null);
    const form = new FormData();
    // React Native's FormData sends a { uri, name, type } part, which its types call a string.
    fillDocumentUploadForm<string>(form, { title: title.trim(), kind, application_id: applicationId ?? null, file: filePart(file) });
    try {
      await uploadDocument(form).unwrap();
      onClose();
      showToast(MESSAGES.uploaded);
    } catch (error) {
      setFailure(documentUploadFailure(null, error));
    }
  }

  return (
    <FormSheet failure={failure} hasUnsavedChanges={file !== null || title.trim() !== "" || kind !== "cover_letter"} isBusy={isBusy} isOpen onRequestClose={onClose} title={MESSAGES.uploadTitle}>
      <View style={{ gap: spacing.xs }}>
        <FieldLabel label={MESSAGES.fileLabel} required />
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.fileHint}</Text>
        {file ? (
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }} testID="upload-file">
            {file.size == null ? file.name : `${file.name} (${formatFileSize(file.size)})`}
          </Text>
        ) : null}
        <LoadingButton accessibilityHint={fileError} accessibilityLabel={isPicking ? undefined : requiredFieldLabel(file ? MESSAGES.chooseAnother : MESSAGES.chooseFile, true)} disabled={isUploading} isLoading={isPicking} loadingText={MESSAGES.choosing} onPress={choose} variant="secondary">
          {file ? MESSAGES.chooseAnother : MESSAGES.chooseFile}
        </LoadingButton>
        <FieldError message={fileError} name={MESSAGES.fileLabel} />
      </View>
      <FormField {...fields.field("title")} counter={characterCounter(title.trim(), DOCUMENT_TITLE_MAX_LENGTH)} editable={!isBusy} error={titleError} label={MESSAGES.titleLabel} onChangeText={setTitle} placeholder={MESSAGES.titlePlaceholder} required value={title} />
      <ChoiceGroup disabled={isBusy} label={MESSAGES.kindLabel} onChange={setKind} options={DOCUMENT_KIND_OPTIONS} required value={kind} />
      {/* Nothing to press while the picker is up; Cancel also waits out an upload, as closing the sheet does. */}
      <SheetButtons
        cancelLabel={MESSAGES.cancel}
        disabled={isPicking}
        isSubmitting={isUploading}
        onSubmit={upload}
        submitLabel={MESSAGES.uploadSubmit}
        submittingLabel={MESSAGES.uploading}
      />
    </FormSheet>
  );
}
