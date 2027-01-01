from typing import TypedDict


class AdvisorUnassignedExpense(TypedDict):
    id: str
    date: str
    vendor: str | None
    amount: float
    category: str | None
    description: str | None
    is_capital_improvement: bool | None
