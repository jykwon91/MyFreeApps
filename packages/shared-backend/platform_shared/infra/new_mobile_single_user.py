"""The sign-in side of a single-user app's phone app: no sign-up screen, because the website has no /register.

The template ships the open-registration shape. For an app whose web routes have no ``/register`` (its
operator account is seeded, nobody signs up), ``new_mobile`` applies these edits to the generated copy:
sign-in passes ``registration="invite_only"``, the sign-up screen and its stack entry go, and the
sign-in test expects no sign-up link. Each edit names the exact template text it replaces and
raises :class:`ScaffoldError` if that text has moved, so the template and this can't drift apart silently.
"""

from __future__ import annotations

from pathlib import Path

from platform_shared.infra.new_app import ScaffoldError

REGISTER_ROUTE = "/register"

_REGISTER_SCREEN = Path("app/register.tsx")

_EDITS: dict[Path, tuple[tuple[str, str], ...]] = {
    Path("app/sign-in.tsx"): (
        (
            "// An invite-only app passes registration=\"invite_only\" instead of onCreateAccount, deletes app/register.tsx and its\n"
            "// stack screen, and maps /register in screen-map.yaml to a not_on_mobile reason.\n",
            "// Single-user: the backend mounts no /register route, so the screen offers no sign-up (registration=\"invite_only\").\n",
        ),
        ('      onCreateAccount={() => router.push("/register")}\n', '      registration="invite_only"\n'),
    ),
    Path("src/features/account/RootStack.tsx"): (
        (
            "        {/* Opened from sign-in, so they push over it and go back to it. */}\n"
            '        <Stack.Screen name="register" options={{ headerShown: true, title: "", headerBackTitle: "Sign in" }} />\n',
            "        {/* Opened from sign-in, so it pushes over it and goes back to it. */}\n",
        ),
    ),
    Path("__tests__/signIn.test.tsx"): (
        (
            "// Sign-up and password reset are screens of the app; a phone app never sends them to its own website.\n",
            "// Password reset is a screen of the app, never the website; this single-user app offers no sign-up at all.\n",
        ),
        (
            "it(\"opens the app's own sign-up and forgot-password screens, never the website\"",
            "it(\"opens the app's own forgot-password screen, offers no sign-up, and never opens the website\"",
        ),
        (
            '    await fireEvent.press(screen.getByRole("link", { name: "New here? Create an account" }));\n'
            '    expect(mockPush).toHaveBeenLastCalledWith("/register");\n',
            '    expect(screen.queryByRole("link", { name: "New here? Create an account" })).toBeNull();\n'
            "    expect(screen.getByText(/invite-only/)).toBeTruthy();\n",
        ),
    ),
}


def is_single_user(routes: set[str]) -> bool:
    return REGISTER_ROUTE not in routes


def apply(mobile_dir: Path) -> None:
    """Edit the generated ``mobile_dir`` in place."""
    for rel, edits in _EDITS.items():
        path = mobile_dir / rel
        text = path.read_text(encoding="utf-8")
        for old, new in edits:
            if text.count(old) != 1:
                raise ScaffoldError(
                    f"infra/templates/scaffold-mobile/{rel.as_posix()} no longer has the text new_mobile replaces "
                    f"for a single-user app ({old.strip()[:60]!r}); update new_mobile_single_user.py with it."
                )
            text = text.replace(old, new)
        path.write_text(text, encoding="utf-8", newline="\n")
    (mobile_dir / _REGISTER_SCREEN).unlink()
