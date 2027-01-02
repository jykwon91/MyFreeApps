/** Words heard so far: the segments the recognizer has finished, then the one still being heard. */
export function joinHeard(committed: string, interim: string): string {
  return [committed, interim].map((part) => part.trim()).filter((part) => part !== "").join(" ");
}
