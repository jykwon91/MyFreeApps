"""The names `@platform/mobile` exports that need a signed-in session to render or run.

A file needs one when it reads the session (``useSession()`` or ``useContext(SessionContext)``) or imports a
file that does. Those throw without a SessionProvider, which a phone app without sign-in doesn't have, and
TypeScript can't see it.
"""

from __future__ import annotations

import re
from pathlib import Path

_READS_SESSION = re.compile(r"useSession\(\)|useContext\(SessionContext\)")
_RELATIVE_IMPORT = re.compile(r"""from\s+["'](\.{1,2}/[^"']+)["']""")
_BARREL_EXPORT = re.compile(r"""^export\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["'](\./[^"']+)["'];""", re.MULTILINE)
_SUFFIXES = (".ts", ".tsx", "/index.ts", "/index.tsx")


def _resolve(importer: Path, spec: str) -> Path | None:
    base = (importer.parent / spec).resolve()
    for suffix in _SUFFIXES:
        candidate = Path(f"{base}{suffix}")
        if candidate.is_file():
            return candidate
    return None


def _session_bound_files(src: Path) -> set[Path]:
    files = [p.resolve() for p in src.rglob("*.ts*") if "__tests__" not in p.parts]
    imports = {
        f: {r for spec in _RELATIVE_IMPORT.findall(f.read_text(encoding="utf-8")) if (r := _resolve(f, spec))}
        for f in files
    }
    bound = {f for f in files if _READS_SESSION.search(f.read_text(encoding="utf-8"))}
    while True:
        more = {f for f in files if f not in bound and imports[f] & bound}
        if not more:
            return bound
        bound |= more


def session_bound_exports(shared_mobile_src: Path) -> set[str]:
    bound = _session_bound_files(shared_mobile_src)
    index = shared_mobile_src / "index.ts"
    names: set[str] = set()
    for members, spec in _BARREL_EXPORT.findall(index.read_text(encoding="utf-8")):
        if _resolve(index.resolve(), spec) in bound:
            names |= {m.split(" as ")[-1].strip() for m in members.split(",") if m.strip()}
    return names


_BARREL_IMPORT = re.compile(r"""import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["']@platform/mobile["']""")


def barrel_imports(source: str) -> set[str]:
    """The names a source file imports from the `@platform/mobile` barrel."""
    return {
        m.split(" as ")[0].replace("type ", "").strip()
        for members in _BARREL_IMPORT.findall(source)
        for m in members.split(",")
        if m.strip()
    }
