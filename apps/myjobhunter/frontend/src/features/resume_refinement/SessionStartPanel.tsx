import { aiActionErrorMessage } from "@/lib/aiActionErrorMessage";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles } from "lucide-react";
import {
  EmptyState,
  LoadingButton,
  Skeleton,
  showError,
  useRadioGroup,
} from "@platform/ui";
import { resumesApi, useListResumeJobsQuery } from "@myjobhunter/api-client/store/resumesApi";
import { RESUME_JOBS_POLL_INTERVAL_MS } from "@myjobhunter/api-client/constants/resumeJobsPolling";
import { useStartRefinementSessionMutation } from "@myjobhunter/api-client/store/resumeRefinementApi";
import { completedResumeJobs } from "@myjobhunter/api-client/utils/completedResumeJobs";
import { resumeJobsInFlight } from "@myjobhunter/api-client/utils/resumeJobsInFlight";
import ResumeJobOption from "@/features/resume_refinement/ResumeJobOption";
import AiNotEnabledNotice from "@/components/AiNotEnabledNotice";
import { useAiEnabled } from "@/hooks/useAiEnabled";

interface SessionStartPanelProps {
  onSessionStarted: (sessionId: string) => void;
}

export default function SessionStartPanel({ onSessionStarted }: SessionStartPanelProps) {
  const navigate = useNavigate();
  const aiEnabled = useAiEnabled();
  const cached = resumesApi.endpoints.listResumeJobs.useQueryState().data;
  // Poll only while an upload is still being read, so it appears here once it finishes.
  const isReading = resumeJobsInFlight(cached ?? []).length > 0;
  const { data: jobs, isLoading, isError, isFetching, refetch } = useListResumeJobsQuery(undefined, {
    pollingInterval: isReading ? RESUME_JOBS_POLL_INTERVAL_MS : 0,
    skipPollingIfUnfocused: true,
  });
  const [startSession, { isLoading: isStarting }] = useStartRefinementSessionMutation();
  const [picked, setPicked] = useState<string | null>(null);

  const completedJobs = completedResumeJobs(jobs);
  const { getRadioProps } = useRadioGroup(
    completedJobs.map((job) => job.id),
    picked,
    setPicked,
  );

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  // A failed first load says nothing about whether a resume was uploaded; a failed poll keeps the list.
  if (isError && !jobs) {
    return (
      <EmptyState
        icon={<Sparkles className="size-8 text-muted-foreground" />}
        heading="We couldn't load your resumes"
        body="Check your connection and try again. Your uploaded resumes are still saved."
        action={{ label: "Try again", onClick: () => void refetch(), loading: isFetching }}
      />
    );
  }

  if (completedJobs.length === 0 && isReading) {
    return (
      <EmptyState
        icon={<Sparkles className="size-8 text-muted-foreground" />}
        heading="Reading your resume"
        body="This usually takes under a minute. It shows up here to pick once it's read."
      />
    );
  }

  if (completedJobs.length === 0) {
    return (
      <EmptyState
        icon={<Sparkles className="size-8 text-muted-foreground" />}
        heading="Upload a resume first"
        body="The refinement loop iterates on a resume you've already uploaded and parsed. Head to Profile to upload one, then come back."
        action={{ label: "Go to Profile", onClick: () => navigate("/profile") }}
      />
    );
  }

  async function handleStart() {
    if (!picked) return;
    try {
      const session = await startSession({ source_resume_job_id: picked }).unwrap();
      onSessionStarted(session.id);
    } catch (err) {
      showError(aiActionErrorMessage(err, "resumeRefinement"));
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Pick the resume you want to refine. We'll critique it, suggest specific
        rewrites, and you'll iterate until you're happy.
      </p>
      <div role="radiogroup" aria-label="Resume to refine" className="space-y-2">
        {completedJobs.map((job) => (
          <ResumeJobOption
            key={job.id}
            job={job}
            selected={picked === job.id}
            radioProps={getRadioProps(job.id)}
          />
        ))}
      </div>
      {!aiEnabled && <AiNotEnabledNotice />}
      <div className="flex justify-end">
        <LoadingButton
          isLoading={isStarting}
          loadingText="Starting…"
          disabled={!picked || !aiEnabled}
          onClick={handleStart}
        >
          Start refinement
        </LoadingButton>
      </div>
    </div>
  );
}
