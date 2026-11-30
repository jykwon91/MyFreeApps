import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";

export interface HeldWrites {
  /** Every write attempted since they were held, in order. */
  attempts: AxiosRequestConfig[];
  /** Lets every held write through, so nothing is left waiting when the test ends. */
  release: () => void;
}

/** Reads carry on; writes wait, and are counted, until released: for what shows while a save is on its way. */
export function holdAndCountWrites(): HeldWrites {
  const answer = api.defaults.adapter as AxiosAdapter;
  const attempts: AxiosRequestConfig[] = [];
  const waiting: (() => void)[] = [];
  api.defaults.adapter = (config) => {
    if (config.method?.toLowerCase() === "get") return answer(config);
    attempts.push(config);
    return new Promise((resolve) => waiting.push(() => resolve(answer(config))));
  };
  return { attempts, release: () => waiting.splice(0).forEach((letGo) => letGo()) };
}
