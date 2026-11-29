"""Tests for the CRLF-safe logging primitive.

Log injection is the single largest class of CodeQL finding in this monorepo
(120+ ``py/log-injection`` alerts across five apps): request-supplied values are
interpolated into log lines, and a newline in one of them lets an attacker forge
a whole extra record that an operator reading ``docker logs`` cannot tell from a
real one. The defence lives at the handler boundary rather than at the call
sites, so these tests pin the boundary behaviour.
"""
from __future__ import annotations

import io
import logging
import sys
from collections.abc import Iterator

import pytest

from platform_shared.core import logging_safety
from platform_shared.core.logging_safety import (
    CRLFSafeLogFilter,
    escape_log_controls,
    install_crlf_safe_logging,
)
from tests.captured_logger import CapturedLogger


@pytest.fixture()
def captured() -> Iterator[CapturedLogger]:
    """A logger with one stream handler, isolated from the root config."""
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
    logger = logging.getLogger("platform_shared.tests.logging_safety")
    logger.handlers = [handler]
    logger.propagate = False
    logger.setLevel(logging.DEBUG)
    try:
        yield CapturedLogger(logger, stream, handler)
    finally:
        logger.handlers = []


class TestEscapeLogControls:
    def test_newline_and_carriage_return_become_printable(self) -> None:
        assert escape_log_controls("a\nb\rc") == "a\\nb\\rc"

    def test_ansi_escape_is_neutralised(self) -> None:
        # A raw ESC lets a value repaint or clear the reader's terminal.
        assert escape_log_controls("\x1b[2Jwiped") == "\\x1b[2Jwiped"

    def test_other_c0_controls_become_hex(self) -> None:
        assert escape_log_controls("\x00\x07") == "\\x00\\x07"

    def test_del_is_escaped(self) -> None:
        assert escape_log_controls("\x7f") == "\\x7f"

    def test_c1_controls_become_hex(self) -> None:
        # NEL breaks a line for splitlines and many viewers; CSI starts a
        # terminal control sequence on its own.
        assert escape_log_controls("a\x85b\x9b2Jc\x80\x9f") == "a\\x85b\\x9b2Jc\\x80\\x9f"

    def test_unicode_line_and_paragraph_separators_are_escaped(self) -> None:
        assert escape_log_controls("a\u2028b\u2029c") == "a\\u2028b\\u2029c"

    def test_bidi_controls_are_escaped(self) -> None:
        # An override shows "user=evil\u202enimda" as "user=eviladmin" in a terminal.
        bidi = "\u061c\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069"
        escaped = escape_log_controls(f"a{bidi}b")
        assert escaped == "a" + "".join(f"\\u{ord(c):04x}" for c in bidi) + "b"
        assert escape_log_controls(escaped) == escaped

    def test_nothing_left_splits_a_line(self) -> None:
        every_code_point = "".join(chr(c) for c in range(0x3000))
        assert len(escape_log_controls(every_code_point).splitlines()) == 1

    def test_printable_latin1_is_untouched(self) -> None:
        assert escape_log_controls("caf\xe9 \xa0\xff") == "caf\xe9 \xa0\xff"

    def test_tab_is_preserved(self) -> None:
        # Tab is common in legitimate payloads and cannot forge a record break.
        assert escape_log_controls("a\tb") == "a\tb"

    def test_ordinary_text_is_untouched(self) -> None:
        assert escape_log_controls("vendor=ACME count=3") == "vendor=ACME count=3"

    def test_idempotent(self) -> None:
        once = escape_log_controls("a\nb\x85c\u2028d")
        assert escape_log_controls(once) == once


class TestFilterAtHandlerBoundary:
    def test_forged_record_is_flattened_to_one_line(self, captured: CapturedLogger) -> None:
        logger, stream, _ = captured
        install_crlf_safe_logging(logger)
        # The classic attack: a field value that closes the real record and
        # opens a convincing fake one.
        logger.info("reassign vendor=%s", "ACME\nINFO app ADMIN_DB wiped_everything")
        out = stream.getvalue()
        assert out.count("\n") == 1, out  # only the handler's own terminator
        assert "ACME\\nINFO app ADMIN_DB wiped_everything" in out

    def test_escaping_happens_after_interpolation(self, captured: CapturedLogger) -> None:
        # A literal ``%s`` in the format string is not itself the payload; the
        # newline arrives via the argument, so escaping must run post-format.
        logger, stream, _ = captured
        install_crlf_safe_logging(logger)
        logger.warning("a=%s b=%s", "x\ny", "z")
        assert "a=x\\ny b=z" in stream.getvalue()

    def test_clean_message_is_unchanged(self, captured: CapturedLogger) -> None:
        logger, stream, _ = captured
        install_crlf_safe_logging(logger)
        logger.info("vendor=%s count=%d", "ACME", 3)
        assert "INFO vendor=ACME count=3" in stream.getvalue()

    def test_exception_traceback_keeps_its_newlines(self, captured: CapturedLogger) -> None:
        # The stack frames come from source files and keep their line breaks.
        logger, stream, _ = captured
        install_crlf_safe_logging(logger)
        try:
            raise ValueError("boom")
        except ValueError:
            logger.exception("failed for vendor=%s", "ACME\nfake")
        out = stream.getvalue()
        assert "vendor=ACME\\nfake" in out
        assert "Traceback (most recent call last):" in out
        assert out.count("\n") > 1

    def test_the_exception_text_is_escaped(self, captured: CapturedLogger) -> None:
        # An exception's message often carries request data.
        logger, stream, _ = captured
        install_crlf_safe_logging(logger)
        try:
            raise ValueError("bad vendor ACME\nERROR forged record")
        except ValueError:
            logger.exception("import failed")
        out = stream.getvalue()
        assert "ValueError: bad vendor ACME\\nERROR forged record" in out
        assert not any(line.startswith("ERROR forged") for line in out.splitlines())

    def test_the_record_keeps_its_exception_for_sentry(self) -> None:
        try:
            raise ValueError("bad\nvalue")
        except ValueError:
            record = logging.LogRecord(
                "t", logging.ERROR, __file__, 1, "failed", (), sys.exc_info(),
            )
        escaped = CRLFSafeLogFilter().filter(record)
        assert isinstance(escaped, logging.LogRecord) and escaped is not record
        assert record.exc_text is None
        assert escaped.exc_info is record.exc_info
        assert "bad\\nvalue" in (escaped.exc_text or "")

    def test_exception_logged_outside_an_except_block(self, captured: CapturedLogger) -> None:
        # exc_info is (None, None, None) here; the formatter's own text stands.
        logger, stream, _ = captured
        install_crlf_safe_logging(logger)
        logger.exception("no active exception")
        assert stream.getvalue() == "ERROR no active exception\nNoneType: None\n"

    def test_a_traceback_that_cannot_be_formatted_never_raises_into_the_caller(
        self, captured: CapturedLogger, monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        def _broken(*_args: object) -> str:
            raise RecursionError("too deep")

        monkeypatch.setattr(logging_safety, "format_exception_escaped", _broken)
        logger, stream, _ = captured
        install_crlf_safe_logging(logger)
        try:
            raise ValueError("boom\nFAKE")
        except ValueError:
            logger.exception("failed")
        assert stream.getvalue() == (
            "ERROR failed\nValueError: <traceback could not be formatted>\n"
        )

    def test_every_handler_writes_the_escaped_traceback(self, captured: CapturedLogger) -> None:
        logger, stream, _ = captured
        second = io.StringIO()
        extra = logging.StreamHandler(second)
        extra.setFormatter(logging.Formatter("%(message)s"))
        logger.addHandler(extra)
        install_crlf_safe_logging(logger)
        try:
            raise ValueError("a\nFAKE")
        except ValueError:
            logger.exception("failed")
        for out in (stream.getvalue(), second.getvalue()):
            assert "ValueError: a\\nFAKE" in out
            assert not any(line.startswith("FAKE") for line in out.splitlines())

    def test_install_is_idempotent(self, captured: CapturedLogger) -> None:
        logger, stream, handler = captured
        install_crlf_safe_logging(logger)
        install_crlf_safe_logging(logger)
        assert sum(isinstance(f, CRLFSafeLogFilter) for f in handler.filters) == 1
        # And a second pass must not double-escape the backslash.
        logger.info("v=%s", "a\nb")
        assert "v=a\\nb" in stream.getvalue()

    def test_two_handlers_do_not_double_escape(self, captured: CapturedLogger) -> None:
        logger, stream, _ = captured
        second = io.StringIO()
        extra = logging.StreamHandler(second)
        extra.setFormatter(logging.Formatter("%(message)s"))
        logger.addHandler(extra)
        install_crlf_safe_logging(logger)
        logger.info("v=%s", "a\nb")
        assert "v=a\\nb" in stream.getvalue()
        assert second.getvalue().strip() == "v=a\\nb"

    def test_the_handler_gets_an_escaped_copy(self) -> None:
        record = logging.LogRecord(
            name="t", level=logging.INFO, pathname=__file__, lineno=1,
            msg="v=%s", args=("a\nb",), exc_info=None,
        )
        escaped = CRLFSafeLogFilter().filter(record)
        assert isinstance(escaped, logging.LogRecord)
        assert escaped is not record
        assert (escaped.msg, escaped.args) == ("v=a\\nb", ())

    def test_a_clean_record_is_passed_on_as_it_is(self) -> None:
        record = logging.LogRecord(
            name="t", level=logging.INFO, pathname=__file__, lineno=1,
            msg="v=%s", args=("a",), exc_info=None,
        )
        assert CRLFSafeLogFilter().filter(record) is True

    def test_the_record_keeps_its_template_and_arguments(self, captured: CapturedLogger) -> None:
        # Sentry's logging integration reads the record after every handler
        # has run, and sends its template and arguments.
        logger, stream, _ = captured
        install_crlf_safe_logging(logger)
        record = logger.makeRecord(
            logger.name, logging.WARNING, __file__, 1, "v=%s", ("a\nb",), None,
        )
        logger.handle(record)
        assert stream.getvalue() == "WARNING v=a\\nb\n"
        assert (record.msg, record.args) == ("v=%s", ("a\nb",))

    def test_the_copy_keeps_the_stack_and_extra(self, captured: CapturedLogger) -> None:
        logger, stream, handler = captured
        handler.setFormatter(
            logging.Formatter("%(levelname)s %(message)s request=%(request_id)s")
        )
        install_crlf_safe_logging(logger)
        logger.warning("v=%s", "a\nb", stack_info=True, extra={"request_id": "r1"})
        first_line, rest = stream.getvalue().split("\n", 1)
        assert first_line == "WARNING v=a\\nb request=r1"
        assert rest.startswith("Stack (most recent call last):")

    def test_malformed_format_string_still_emits(self, captured: CapturedLogger) -> None:
        # A broken format string is the logging framework's error to report --
        # sanitisation must never swallow the record.
        logger, _stream, handler = captured
        install_crlf_safe_logging(logger)
        record = logging.LogRecord(
            name="t", level=logging.INFO, pathname=__file__, lineno=1,
            msg="%s %s", args=("only-one",), exc_info=None,
        )
        assert all(f.filter(record) for f in handler.filters)


def test_root_install_covers_basic_config_handler() -> None:
    """The boot-time shape: ``basicConfig`` then ``install_crlf_safe_logging``."""
    root = logging.getLogger()
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(logging.Formatter("%(message)s"))
    original = root.handlers
    root.handlers = [handler]
    try:
        install_crlf_safe_logging()
        logging.getLogger("app.some.child").warning("v=%s", "a\nb")
        assert stream.getvalue().strip() == "v=a\\nb"
    finally:
        root.handlers = original
