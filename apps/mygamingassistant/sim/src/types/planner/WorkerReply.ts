import type { JobResult } from './JobResult';

export type WorkerReply = { readonly ok: true; readonly result: JobResult } | { readonly ok: false; readonly error: string };
