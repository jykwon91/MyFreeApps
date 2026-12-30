"""Defined tax form boxes the tax advisor never receives: they hold an identifier
or an address, and no advisor rule reads them. The advisor gets only boxes
defined in ``TAX_FORM_FIELD_DEFINITIONS`` minus these."""

ADVISOR_EXCLUDED_FIELD_IDS: dict[str, frozenset[str]] = {
    "w2": frozenset({"box_15_state"}),  # the state, and on a real W-2 the employer state ID with it
    "1098": frozenset({"box_8"}),  # address of the property securing the mortgage
    "1095_a": frozenset({
        "box_1",  # marketplace identifier
        "box_2",  # marketplace-assigned policy number
        "box_11a", "box_11b", "box_11c",  # city, state, ZIP of the covered person
    }),
    "1099_k": frozenset({"box_7"}),  # state ID number
    "1099_nec": frozenset({"box_6"}),  # payer's state no.
    "1099_misc": frozenset({"box_17"}),  # payer's state no.
    "1099_r": frozenset({"box_15"}),  # payer's state no.
}
