import { Worker } from 'node:worker_threads';
import type { JobResult } from '../types/planner/JobResult';
import type { SimExecutor } from '../types/planner/SimExecutor';
import type { SimJob } from '../types/planner/SimJob';
import type { WorkerReply } from '../types/planner/WorkerReply';

interface Pending {
  readonly job: SimJob;
  readonly resolve: (result: JobResult) => void;
  readonly reject: (error: Error) => void;
}

/** `size` worker threads, one job each at a time, in the order asked. A thread dying fails the run. */
export function workerPool(size: number): SimExecutor {
  const queue: Pending[] = [];
  const busy = new Map<Worker, Pending>();
  const idle: Worker[] = [];
  let failure: Error | undefined;
  let closing = false;

  const fail = (error: Error) => {
    failure ??= error;
    for (const pending of [...busy.values(), ...queue.splice(0)]) pending.reject(failure);
    busy.clear();
  };

  const dispatch = () => {
    while (idle.length > 0 && queue.length > 0) {
      const worker = idle.pop()!;
      const pending = queue.shift()!;
      busy.set(worker, pending);
      worker.postMessage(pending.job);
    }
  };

  const workers = Array.from({ length: size }, () => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { execArgv: ['--import', 'tsx'] });
    worker.on('message', (reply: WorkerReply) => {
      const pending = busy.get(worker);
      busy.delete(worker);
      idle.push(worker);
      if (reply.ok) pending?.resolve(reply.result);
      else pending?.reject(new Error(reply.error));
      dispatch();
    });
    worker.on('error', fail);
    worker.on('exit', (code) => {
      if (!closing) fail(new Error(`a sim worker exited with code ${code}`));
    });
    idle.push(worker);
    return worker;
  });

  return {
    run: (job) =>
      new Promise((resolve, reject) => {
        if (failure) return reject(failure);
        queue.push({ job, resolve, reject });
        dispatch();
      }),
    close: async () => {
      closing = true;
      await Promise.all(workers.map((worker) => worker.terminate()));
    },
  };
}
