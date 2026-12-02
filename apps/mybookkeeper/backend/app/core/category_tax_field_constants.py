"""Names of the transaction fields derived from its category.

A writer that changes a category passes the fields the same edit set outright,
so a person's value wins over the derived one.
"""
TAX_RELEVANT_FIELD = "tax_relevant"
SCHEDULE_E_LINE_FIELD = "schedule_e_line"
