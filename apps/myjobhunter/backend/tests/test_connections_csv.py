"""Reading LinkedIn's connections export. All names are made up."""
from __future__ import annotations

import io
import zipfile
from datetime import date

import pytest

from app.core.linkedin_connection_limits import CONNECTIONS_CSV_MAX_BYTES
from app.services.people import connections_file
from app.services.people.connections_csv import parse_connections_csv
from app.services.people.connections_file import read_connections_text
from app.services.people.connections_file_error import ConnectionsFileError

HEADER = "First Name,Last Name,URL,Email Address,Company,Position,Connected On\n"
PREAMBLE = (
    'Notes:\n"When exporting your connection data, you may notice that some of the email '
    'addresses are missing."\n\n'
)
ADA = "Ada,Example,https://www.linkedin.com/in/ada-example,ada@example.com,Acme Inc.,Engineer,05 Jan 2024\n"


def _zip(members: dict[str, str | bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, body in members.items():
            archive.writestr(name, body)
    return buffer.getvalue()


def test_a_row() -> None:
    parsed = parse_connections_csv(HEADER + ADA)
    assert parsed.skipped == 0
    assert parsed.rows == [{
        "first_name": "Ada",
        "last_name": "Example",
        "profile_url": "https://www.linkedin.com/in/ada-example/",
        "linkedin_slug": "ada-example",
        "company_raw": "Acme Inc.",
        "company_key": "acme",
        "position": "Engineer",
        "connected_on": date(2024, 1, 5),
    }]


def test_the_email_column_is_dropped() -> None:
    assert "ada@example.com" not in repr(parse_connections_csv(HEADER + ADA).rows)


@pytest.mark.parametrize("newline", ["\n", "\r\n"])
def test_preamble_and_bom(newline: str) -> None:
    content = (PREAMBLE + HEADER + ADA).replace("\n", newline).encode("utf-8-sig")
    parsed = parse_connections_csv(read_connections_text("Connections.csv", content))
    assert [row["first_name"] for row in parsed.rows] == ["Ada"]
    assert parsed.skipped == 0


def test_quoted_commas_and_quotes() -> None:
    line = 'Grace,"Sample, PhD",,,"Globex, LLC","Head of ""Platform"", Infra",bad date\n'
    row = parse_connections_csv(HEADER + line).rows[0]
    assert row["last_name"] == "Sample, PhD"
    assert row["company_raw"] == "Globex, LLC"
    assert row["company_key"] == "globex"
    assert row["position"] == 'Head of "Platform", Infra'
    assert row["connected_on"] is None


def test_a_blank_or_unreadable_url_keeps_the_row() -> None:
    text = HEADER + "Blank,Url,,,Acme,,\n" + "Odd,Url,https://example.com/odd,,Acme,,\n"
    blank, odd = parse_connections_csv(text).rows
    assert (blank["profile_url"], blank["linkedin_slug"]) == (None, None)
    assert (odd["profile_url"], odd["linkedin_slug"]) == ("https://example.com/odd", None)


def test_bad_rows_are_skipped_and_counted() -> None:
    text = HEADER + "".join([
        "Too,Few\n",
        "Too,Many,,,Acme,Engineer,05 Jan 2024,extra\n",
        ",,https://www.linkedin.com/in/no-name,,Acme,,\n",
        "x" * 101 + ",Long,,,Acme,,\n",
        "Nul\x00,Byte,,,Acme,,\n",
        "\n",
        ",,,,,,\n",
        ADA,
        ADA,  # The same profile twice.
    ])
    parsed = parse_connections_csv(text)
    assert [row["first_name"] for row in parsed.rows] == ["Ada"]
    assert parsed.skipped == 6


def test_an_unclosed_quote_counts_the_lines_it_swallows() -> None:
    text = HEADER + ADA + 'Bad,"Quote,,,Acme,,\nLost,One,,,Acme,,\nLost,Two,,,Acme,,\n'
    parsed = parse_connections_csv(text)
    assert len(parsed.rows) == 1
    assert parsed.skipped == 3


@pytest.mark.parametrize("text", ["", "name,employer\nAda,Acme\n", PREAMBLE])
def test_no_header_row(text: str) -> None:
    with pytest.raises(ConnectionsFileError, match="doesn't look like"):
        parse_connections_csv(text)


class TestFile:
    def test_only_connections_csv_is_read_from_a_zip(self) -> None:
        content = _zip({"messages.csv": "private", "folder/Connections.csv": HEADER + ADA})
        assert read_connections_text("Export.ZIP", content) == HEADER + ADA

    @pytest.mark.parametrize(
        ("filename", "content", "status", "message"),
        [
            ("contacts.xlsx", b"x", 415, "Upload Connections.csv"),
            ("export.zip", b"not a zip", 422, "couldn't open"),
            ("export.zip", _zip({"messages.csv": "x"}), 422, "no Connections.csv"),
            ("Connections.csv", b"\xff\xfe\x00A", 422, "couldn't read"),
        ],
    )
    def test_refusals(self, filename: str, content: bytes, status: int, message: str) -> None:
        with pytest.raises(ConnectionsFileError, match=message) as raised:
            read_connections_text(filename, content)
        assert raised.value.status_code == status

    def test_zip_bomb(self) -> None:
        content = _zip({"Connections.csv": b"0" * (CONNECTIONS_CSV_MAX_BYTES + 1)})
        assert len(content) < 100_000
        with pytest.raises(ConnectionsFileError, match="too large") as raised:
            read_connections_text("export.zip", content)
        assert raised.value.status_code == 413

    def test_zip_that_understates_its_size(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """The header's size is the uploader's claim; what is read is bounded too."""
        monkeypatch.setattr(connections_file, "CONNECTIONS_CSV_MAX_BYTES", 64)
        real = zipfile.ZipFile.infolist

        def _lying(archive: zipfile.ZipFile) -> list[zipfile.ZipInfo]:
            infos = real(archive)
            for info in infos:
                info.file_size = 10
            return infos

        monkeypatch.setattr(zipfile.ZipFile, "infolist", _lying)
        with pytest.raises(ConnectionsFileError):
            read_connections_text("export.zip", _zip({"Connections.csv": b"0" * 1000}))
