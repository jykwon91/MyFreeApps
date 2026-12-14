import { parentPort } from 'node:worker_threads';
import type { SimJob } from '../types/planner/SimJob';
import type { WorkerReply } from '../types/planner/WorkerReply';
import { runJob } from './runJob';

if (!parentPort) throw new Error('runner/worker.ts only runs as a worker thread');
const port = parentPort;

port.on('message', (job: SimJob) => {
  let reply: WorkerReply;
  try {
    reply = { ok: true, result: runJob(job) };
  } catch (error) {
    reply = { ok: false, error: error instanceof Error ? (error.stack ?? error.message) : String(error) };
  }
  port.postMessage(reply);
});
