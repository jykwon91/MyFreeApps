/** Runs async work one piece at a time, in the order asked (createMutex). */
export type Mutex = <T>(work: () => Promise<T>) => Promise<T>;
