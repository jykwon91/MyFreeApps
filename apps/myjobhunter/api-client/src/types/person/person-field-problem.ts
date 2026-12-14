/**
 * What's wrong with one person field.
 * - `identity_required`: no name, email or LinkedIn profile (reported on `name`)
 * - `invalid`: an email that isn't one plain address, or a link that isn't a LinkedIn profile
 * - `too_long`: over the backend's limit for that field
 */
export type PersonFieldProblem = "identity_required" | "invalid" | "too_long";
