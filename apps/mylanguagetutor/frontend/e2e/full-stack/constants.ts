/**
 * What the full-stack suite boots the real backend with. The account is the boot-seeded platform admin
 * (SEED_ADMIN_*): verified and active, so it signs in without email. The password is public and only
 * unlocks a throwaway database; its hash is bcrypt (cost 4) of that password.
 */
export const E2E_ADMIN_EMAIL = "e2e-admin@example.com";
export const E2E_ADMIN_PASSWORD = "e2e-only-not-a-secret-1A";
export const E2E_ADMIN_PASSWORD_HASH = "$2b$04$.5K2J2LU9c4Gqw3hzw0LlOxR8dtVg5C1PfCtOexv0I1OAuoX6MZca"; // gitleaks:allow

/** Off the dev servers' 8010 / 5182 and the mocked suites' ports, so they can run side by side. */
export const BACKEND_PORT = process.env.PW_BACKEND_PORT ?? "8420";
export const FRONTEND_PORT = process.env.PW_PORT ?? "5421";

/** What backend/app/test_helpers/fake_claude.py's build_e2e_fake_claude answers every turn with. */
export const FAKE_TUTOR_REPLY = "¡Hola! ¿Qué quieres tomar?";
export const FAKE_ERROR_SPAN = "un cafe";
export const FAKE_CORRECTED_SPAN = "un café";
export const FAKE_EXPLANATION = "Small slip.";
