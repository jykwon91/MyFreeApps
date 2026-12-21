/**
 * Unit tests for ResumeUploadSection.
 *
 * Covers:
 *   - renders empty state when no jobs exist
 *   - renders job list rows when jobs exist
 *   - calls the upload mutation with FormData when a file is selected
 *   - shows a success toast on successful upload
 *   - shows an error toast on failed upload
 *   - renders skeleton while loading
 *
 * Testing pattern mirrors Profile.test.tsx exactly to share the same
 * mock wiring strategy for @platform/ui and the RTK Query hooks.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DOCUMENT_DOWNLOAD_MESSAGES } from "@/constants/document-download-messages";
import { RESUME_PARSING_REFUSALS } from "@myjobhunter/api-client/constants/resumeParsingRefusals";
import { RATE_LIMITED_MESSAGES } from "@myjobhunter/api-client/constants/rateLimitedMessages";
import type { ResumeUploadJob } from "@myjobhunter/api-client/types/resume-upload-job/resume-upload-job";

// ---------------------------------------------------------------------------
// Mock API hooks — declared before component import per Vitest hoisting rules.
// ---------------------------------------------------------------------------

vi.mock("@myjobhunter/api-client/store/resumesApi", () => ({
  useUploadResumeMutation: vi.fn(),
  useListResumeJobsQuery: vi.fn(),
  useLazyGetResumeDownloadUrlQuery: vi.fn(),
}));

// ---------------------------------------------------------------------------
// Mock child components — use the same null-return pattern as Profile.test.tsx
// avoids lucide-react / @platform/ui deep render in unit tests.
// ---------------------------------------------------------------------------

vi.mock("@/features/profile/ResumeJobRow", () => ({
  default: vi.fn(() => null),
}));

vi.mock("@/features/profile/ResumeUploadSectionSkeleton", () => ({
  default: vi.fn(() => null),
}));

// ---------------------------------------------------------------------------
// Mock @platform/ui — mirrors Profile.test.tsx exactly.
// FileUploadDropzone is added here to avoid importing the real component.
// ---------------------------------------------------------------------------

vi.mock("@platform/ui", () => ({
  showSuccess: vi.fn(),
  showError: vi.fn(),
  extractErrorMessage: (err: unknown) => String(err),
  FileUploadDropzone: ({
    onFilesSelected,
    uploading,
  }: {
    onFilesSelected: (files: File[]) => void;
    uploading?: boolean;
    label?: string;
    helperText?: string;
    accept?: string;
    maxSizeBytes?: number;
  }) => (
    <div>
      {uploading && <span>Uploading...</span>}
      <input
        data-testid="file-input"
        type="file"
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) onFilesSelected(files);
        }}
      />
    </div>
  ),
}));

// ---------------------------------------------------------------------------
// Imports — after all vi.mock calls.
// ---------------------------------------------------------------------------

import {
  useUploadResumeMutation,
  useListResumeJobsQuery,
  useLazyGetResumeDownloadUrlQuery,
} from "@myjobhunter/api-client/store/resumesApi";
import { showSuccess, showError } from "@platform/ui";
import ResumeJobRow from "@/features/profile/ResumeJobRow";
import ResumeUploadSectionSkeleton from "@/features/profile/ResumeUploadSectionSkeleton";
import ResumeUploadSection from "@/features/profile/ResumeUploadSection";

const mockUseUploadResume = vi.mocked(useUploadResumeMutation);
const mockUseListResumeJobs = vi.mocked(useListResumeJobsQuery);
const mockUseLazyGetDownloadUrl = vi.mocked(useLazyGetResumeDownloadUrlQuery);
const mockShowSuccess = vi.mocked(showSuccess);
const mockShowError = vi.mocked(showError);
const mockResumeJobRow = vi.mocked(ResumeJobRow);
const mockResumeUploadSectionSkeleton = vi.mocked(ResumeUploadSectionSkeleton);

// Generic stub mutation: [trigger, { isLoading: false }]
const stubMutation = [vi.fn(), { isLoading: false }] as unknown as ReturnType<typeof useUploadResumeMutation>;

// ---------------------------------------------------------------------------
// Test data
// ---------------------------------------------------------------------------

const STUB_JOB: ResumeUploadJob = {
  id: "job-1",
  profile_id: "profile-1",
  file_filename: "my_resume.pdf",
  file_content_type: "application/pdf",
  file_size_bytes: 12345,
  status: "queued",
  retry_count: 0,
  error_message: null,
  result_parsed_fields: null,
  parser_version: null,
  started_at: null,
  completed_at: null,
  created_at: "2026-05-04T12:00:00Z",
  updated_at: "2026-05-04T12:00:00Z",
};

const stubLazyDownloadTrigger = vi.fn().mockReturnValue({
  unwrap: vi.fn().mockResolvedValue({ url: "https://example.com/resume.pdf" }),
});

function setupDefaultMocks() {
  mockUseListResumeJobs.mockReturnValue({
    data: [],
    isLoading: false,
  } as unknown as ReturnType<typeof useListResumeJobsQuery>);
  mockUseUploadResume.mockReturnValue(stubMutation);
  mockUseLazyGetDownloadUrl.mockReturnValue(
    [stubLazyDownloadTrigger, { isUninitialized: true }, vi.fn()] as unknown as ReturnType<typeof useLazyGetResumeDownloadUrlQuery>,
  );
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe("ResumeUploadSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResumeJobRow.mockReturnValue(false as unknown as ReturnType<typeof ResumeJobRow>);
    mockResumeUploadSectionSkeleton.mockReturnValue(false as unknown as ReturnType<typeof ResumeUploadSectionSkeleton>);
  });

  it("renders the section heading", () => {
    setupDefaultMocks();
    render(<ResumeUploadSection profileId="profile-1" />);
    expect(screen.getByText("Resume")).toBeInTheDocument();
  });

  it("renders empty state when no jobs exist", () => {
    setupDefaultMocks();
    render(<ResumeUploadSection profileId="profile-1" />);
    expect(screen.getByText(/No resumes uploaded yet/i)).toBeInTheDocument();
  });

  it("renders a ResumeJobRow for each job in the list", () => {
    mockUseListResumeJobs.mockReturnValue({
      data: [STUB_JOB],
      isLoading: false,
    } as unknown as ReturnType<typeof useListResumeJobsQuery>);
    mockUseUploadResume.mockReturnValue(stubMutation);
    mockUseLazyGetDownloadUrl.mockReturnValue(
      [stubLazyDownloadTrigger, { isUninitialized: true }, vi.fn()] as unknown as ReturnType<typeof useLazyGetResumeDownloadUrlQuery>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);

    expect(mockResumeJobRow.mock.calls[0][0]).toEqual(
      expect.objectContaining({ job: STUB_JOB }),
    );
  });

  it("says a stored-but-not-read upload was not read, with the stored reason, instead of 'queued'", async () => {
    const reason = RESUME_PARSING_REFUSALS[1]; // the daily-cap text
    const uploadTrigger = vi.fn().mockReturnValue({
      unwrap: vi.fn().mockResolvedValue({ ...STUB_JOB, status: "failed", error_message: reason }),
    });
    setupDefaultMocks();
    mockUseUploadResume.mockReturnValue(
      [uploadTrigger, { isLoading: false }] as unknown as ReturnType<typeof useUploadResumeMutation>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);
    await userEvent.upload(screen.getByTestId("file-input"), new File(["%PDF-1.4 test"], "resume.pdf", { type: "application/pdf" }));

    await waitFor(() => expect(mockShowError).toHaveBeenCalledWith(expect.stringContaining(reason)));
    expect(mockShowSuccess).not.toHaveBeenCalled();
  });

  it("calls the upload mutation with FormData when a file is selected", async () => {
    const uploadTrigger = vi.fn().mockReturnValue({
      unwrap: vi.fn().mockResolvedValue(STUB_JOB),
    });
    setupDefaultMocks();
    mockUseUploadResume.mockReturnValue(
      [uploadTrigger, { isLoading: false }] as unknown as ReturnType<typeof useUploadResumeMutation>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);

    const fileInput = screen.getByTestId("file-input");
    const fakeFile = new File(["%PDF-1.4 test"], "resume.pdf", { type: "application/pdf" });
    await userEvent.upload(fileInput, fakeFile);

    await waitFor(() => {
      expect(uploadTrigger).toHaveBeenCalledOnce();
    });

    const [calledWith] = uploadTrigger.mock.calls[0] as [FormData];
    expect(calledWith).toBeInstanceOf(FormData);
    expect(calledWith.get("file")).toBe(fakeFile);
  });

  it("shows a success toast after a successful upload", async () => {
    const uploadTrigger = vi.fn().mockReturnValue({
      unwrap: vi.fn().mockResolvedValue(STUB_JOB),
    });
    setupDefaultMocks();
    mockUseUploadResume.mockReturnValue(
      [uploadTrigger, { isLoading: false }] as unknown as ReturnType<typeof useUploadResumeMutation>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);

    const fileInput = screen.getByTestId("file-input");
    const fakeFile = new File(["%PDF-1.4 test"], "resume.pdf", { type: "application/pdf" });
    await userEvent.upload(fileInput, fakeFile);

    await waitFor(() => {
      expect(mockShowSuccess).toHaveBeenCalledWith(
        expect.stringContaining("resume.pdf"),
      );
    });
    expect(mockShowError).not.toHaveBeenCalled();
  });

  it("shows an error toast when the server refuses the upload", async () => {
    const uploadTrigger = vi.fn().mockReturnValue({
      unwrap: vi.fn().mockRejectedValue(Object.assign(new Error("413 Payload Too Large"), { status: 413 })),
    });
    setupDefaultMocks();
    mockUseUploadResume.mockReturnValue(
      [uploadTrigger, { isLoading: false }] as unknown as ReturnType<typeof useUploadResumeMutation>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);

    const fileInput = screen.getByTestId("file-input");
    const fakeFile = new File(["%PDF-1.4 test"], "resume.pdf", { type: "application/pdf" });
    await userEvent.upload(fileInput, fakeFile);

    await waitFor(() => {
      expect(mockShowError).toHaveBeenCalledWith("Upload failed: Error: 413 Payload Too Large");
    });
    expect(mockShowSuccess).not.toHaveBeenCalled();
  });

  it.each([
    ["no answer", { status: undefined, data: "Network Error" }, "I lost the connection, so I'm not sure that saved."],
    ["a proxy error", { status: 504, data: "<html>Gateway Timeout</html>" }, "I'm not sure that saved."],
  ])("says the upload may have gone through after %s, rather than inviting a second", async (_case, answer, unsure) => {
    const uploadTrigger = vi.fn().mockReturnValue({ unwrap: vi.fn().mockRejectedValue(answer) });
    setupDefaultMocks();
    mockUseUploadResume.mockReturnValue(
      [uploadTrigger, { isLoading: false }] as unknown as ReturnType<typeof useUploadResumeMutation>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);
    await userEvent.upload(screen.getByTestId("file-input"), new File(["%PDF-1.4 test"], "resume.pdf", { type: "application/pdf" }));

    await waitFor(() => {
      expect(mockShowError).toHaveBeenCalledWith(`${unsure} Check your uploaded resumes before trying again, so you don't end up with two.`);
    });
    expect(mockShowSuccess).not.toHaveBeenCalled();
  });

  it("says nothing about an upload that signing out called off", async () => {
    const uploadTrigger = vi.fn().mockReturnValue({ unwrap: vi.fn().mockRejectedValue({ name: "AbortError", message: "Aborted" }) });
    setupDefaultMocks();
    mockUseUploadResume.mockReturnValue(
      [uploadTrigger, { isLoading: false }] as unknown as ReturnType<typeof useUploadResumeMutation>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);
    await userEvent.upload(screen.getByTestId("file-input"), new File(["%PDF-1.4 test"], "resume.pdf", { type: "application/pdf" }));

    await waitFor(() => expect(uploadTrigger).toHaveBeenCalled());
    expect(mockShowError).not.toHaveBeenCalled();
  });

  it("renders the skeleton while the job list is loading", () => {
    mockUseListResumeJobs.mockReturnValue({
      data: undefined,
      isLoading: true,
    } as unknown as ReturnType<typeof useListResumeJobsQuery>);
    mockUseUploadResume.mockReturnValue(stubMutation);
    mockUseLazyGetDownloadUrl.mockReturnValue(
      [stubLazyDownloadTrigger, { isUninitialized: true }, vi.fn()] as unknown as ReturnType<typeof useLazyGetResumeDownloadUrlQuery>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);

    expect(mockResumeUploadSectionSkeleton).toHaveBeenCalled();
    expect(screen.queryByText(/No resumes uploaded yet/i)).not.toBeInTheDocument();
  });

  it("toasts the upload-limit message on a 429 and takes another file", async () => {
    const uploadTrigger = vi.fn().mockReturnValue({
      unwrap: vi.fn().mockRejectedValue({ status: 429, data: { detail: "Too many attempts" } }),
    });
    setupDefaultMocks();
    mockUseUploadResume.mockReturnValue(
      [uploadTrigger, { isLoading: false }] as unknown as ReturnType<typeof useUploadResumeMutation>,
    );

    render(<ResumeUploadSection profileId="profile-1" />);
    const fakeFile = new File(["%PDF-1.4 test"], "resume.pdf", { type: "application/pdf" });
    await userEvent.upload(screen.getByTestId("file-input"), fakeFile);

    await waitFor(() => {
      expect(mockShowError).toHaveBeenCalledWith(RATE_LIMITED_MESSAGES.resumeUpload);
    });

    await userEvent.upload(screen.getByTestId("file-input"), new File(["%PDF-1.4 two"], "two.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(uploadTrigger).toHaveBeenCalledTimes(2));
  });

  describe("download original", () => {
    const tab = { opener: {}, close: vi.fn(), location: { href: "" } };

    function stubDownloadUrl(url: string) {
      const trigger = vi.fn().mockReturnValue({ unwrap: vi.fn().mockResolvedValue({ url }) });
      setupDefaultMocks();
      mockUseListResumeJobs.mockReturnValue({
        data: [STUB_JOB],
        isLoading: false,
      } as unknown as ReturnType<typeof useListResumeJobsQuery>);
      mockUseLazyGetDownloadUrl.mockReturnValue(
        [trigger, { isUninitialized: true }, vi.fn()] as unknown as ReturnType<typeof useLazyGetResumeDownloadUrlQuery>,
      );
      return trigger;
    }

    async function pressDownload() {
      render(<ResumeUploadSection profileId="profile-1" />);
      const { onDownload } = mockResumeJobRow.mock.calls[0][0];
      await onDownload(STUB_JOB.id);
    }

    beforeEach(() => {
      tab.location.href = "";
      vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    });

    it("opens the tab in the click and sends it to the fresh link", async () => {
      const trigger = stubDownloadUrl("https://files.example.com/resume.pdf");
      await pressDownload();

      expect(window.open).toHaveBeenCalledWith("", "_blank");
      expect(trigger).toHaveBeenCalledWith("job-1");
      expect(tab.location.href).toBe("https://files.example.com/resume.pdf");
    });

    it("refuses a link that isn't http(s)", async () => {
      stubDownloadUrl("javascript:alert(1)");
      await pressDownload();

      expect(tab.location.href).toBe("");
      expect(tab.close).toHaveBeenCalled();
      expect(mockShowError).toHaveBeenCalledWith(DOCUMENT_DOWNLOAD_MESSAGES.unsafeLink);
    });
  });
});
