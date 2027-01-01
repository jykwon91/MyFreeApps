"""Text for a spreadsheet cell that Excel, Numbers and Sheets show instead of running."""

# A cell starting with one of these is read as a formula, which can send the
# sheet's contents elsewhere. The last two hide one behind leading whitespace.
FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")


def as_cell_text(value: str) -> str:
    """Text someone else may have written (a vendor name from an email, say), safe to open.

    The leading apostrophe is the spreadsheets' own mark for "this is text".
    """
    return f"'{value}" if value.lstrip(" ").startswith(FORMULA_STARTS) else value
