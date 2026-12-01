"""The scan that keeps a phone app without sign-in off shared code that needs a session."""

from __future__ import annotations

from pathlib import Path

from tests.session_bound_exports import barrel_imports, session_bound_exports

_SHARED_MOBILE_SRC = Path(__file__).resolve().parents[3] / "packages" / "shared-mobile" / "src"


def test_finds_what_reads_the_session_directly_and_through_imports() -> None:
    names = session_bound_exports(_SHARED_MOBILE_SRC)
    assert {"useSession", "SignInScreen", "RequiredSignInScreen", "DeleteAccountScreen"} <= names
    # AccountSettings never calls useSession itself; it renders AccountSection, which does.
    assert "AccountSettings" in names


def test_leaves_out_what_works_signed_out() -> None:
    names = session_bound_exports(_SHARED_MOBILE_SRC)
    assert not {"RootProviders", "ComingToAppScreen", "useReportedScreen", "installErrorReporting"} & names


def test_reads_the_names_imported_from_the_barrel() -> None:
    source = (
        'import { RootProviders, type AppTab, useSession as useIt } from "@platform/mobile";\n'
        'import { shown } from "@platform/mobile/test-support/shown";\n'
    )
    assert barrel_imports(source) == {"RootProviders", "AppTab", "useSession"}
