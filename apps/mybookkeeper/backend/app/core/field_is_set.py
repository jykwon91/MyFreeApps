"""Whether a transaction field holds something a merge or a fill must not overwrite."""


def field_is_set(value: object) -> bool:
    # False counts as unset so a True flag (a capital improvement) is never
    # lost; 0 stays set because a vacant month's 0 kWh is real usage.
    return value is not None and value is not False and value != ""
