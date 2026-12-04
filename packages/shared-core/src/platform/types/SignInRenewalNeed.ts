/**
 * Whether the sign-in has to be renewed before a request goes out.
 * - `none`: the token store's token is current, or nobody is signed in.
 * - `due`: the token still works but runs out soon. If the renewal gets no answer, it's still sent.
 * - `required`: someone is signed in with no token, or one that has run out. An endpoint anyone may read
 *   would answer that as a stranger's request, so nothing goes out until the sign-in is renewed.
 */
export type SignInRenewalNeed = "none" | "due" | "required";
