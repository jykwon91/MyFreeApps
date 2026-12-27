"""Tier 2 -- the inline theme-bootstrap script every app's ``index.html`` carries.

The script applies the saved dark/light theme before React hydrates, so there is
no flash of the wrong theme. Its single source is
``infra/templates/theme-bootstrap.js``. :mod:`platform_shared.infra.render`
splices it into each ``apps/<slug>/frontend/index.html`` (and the scaffold's) at
the ``<script data-theme-bootstrap>`` tag, and every app's CSP ``script-src``
must list its hash.

The CSP is strict (no ``'unsafe-inline'``), so a browser runs an inline script
only if its exact sha256 is listed. Editing the source therefore changes the
hash: re-run ``python -m platform_shared.infra.render --all``, then replace the old
``'sha256-...'`` in each ``apps/<slug>/app.yaml`` ``csp`` with the value of
:func:`theme_bootstrap_csp_source` (``new_app.py`` reads it from there itself),
and re-render again so each ``Caddyfile.docker`` follows. Take the value by copy,
never by hand (rules/inline-script-csp-hashes.md).
``tests/test_inline_script_csp_hashes.py`` fails until every place agrees.
"""

from __future__ import annotations

import base64
import hashlib
import re
from pathlib import Path

THEME_BOOTSTRAP_SOURCE = Path("infra") / "templates" / "theme-bootstrap.js"

# The tag the script is spliced into. Attributes are not hashed, only the body.
_TAG = re.compile(r"(<script data-theme-bootstrap>)(.*?)(</script>)", re.S)

# The body as the browser hashes it: newline, 6-space indent, code, newline, 4-space indent.
_BODY = "\n      {code}\n    "


def theme_bootstrap_body(repo_root: Path) -> str:
    """The exact text between ``<script>`` and ``</script>`` in every rendered page."""
    code = (repo_root / THEME_BOOTSTRAP_SOURCE).read_text(encoding="utf-8").strip()
    return _BODY.format(code=code)


def theme_bootstrap_csp_source(repo_root: Path) -> str:
    """The ``'sha256-...'`` source expression that allows the script under ``script-src``."""
    digest = hashlib.sha256(theme_bootstrap_body(repo_root).encode("utf-8")).digest()
    return f"'sha256-{base64.b64encode(digest).decode()}'"


def splice_theme_bootstrap(html: str, repo_root: Path) -> str:
    """Return ``html`` with the bootstrap script body replaced by the single source.

    Raises:
        ValueError: ``html`` has no ``<script data-theme-bootstrap>`` tag, or more than one.
    """
    html = html.replace("\r\n", "\n")
    if len(_TAG.findall(html)) != 1:
        raise ValueError("index.html must have exactly one <script data-theme-bootstrap> tag")
    body = theme_bootstrap_body(repo_root)
    return _TAG.sub(lambda m: m.group(1) + body + m.group(3), html, count=1)


def render_index_html(path: Path, repo_root: Path, *, write: bool) -> tuple[str, str]:
    """Render one ``index.html``. Returns ``(rendered, current)``; writes when ``write``."""
    current = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    rendered = splice_theme_bootstrap(current, repo_root)
    if write and rendered != current:
        path.write_text(rendered, encoding="utf-8", newline="\n")
    return rendered, current
