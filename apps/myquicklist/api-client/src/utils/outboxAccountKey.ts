/** The account an outbox row belongs to: the sign-in email, trimmed and lowercased, so signing in as "Jason@x" finds the notes "jason@x" left. */
export function outboxAccountKey(email: string): string {
  return email.trim().toLowerCase();
}
