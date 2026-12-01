export interface JobStatus {
  id: string;
  name: string;
  next_run_at: string | null;
  trigger: string;
}

export interface SchedulerStatusResponse {
  running: boolean;
  jobs: JobStatus[];
}

export interface TriggerResponse {
  job_id: string;
  triggered: boolean;
  message: string;
}
