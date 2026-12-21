/** The line that tells learners how long practice transcripts are kept. */
export function transcriptRetentionNotice(days: number): string {
  return `Practice transcripts are deleted after ${days} ${days === 1 ? "day" : "days"} of inactivity.`;
}
