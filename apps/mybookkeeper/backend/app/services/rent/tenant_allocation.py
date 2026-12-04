"""One tenant's charges, payments and keep-overpayment choices, allocated."""
from __future__ import annotations

import uuid
from dataclasses import dataclass

from app.models.rent.rent_charge import RentCharge
from app.models.rent.rent_kept_overpayment import RentKeptOverpayment
from app.models.rent.rent_schedule import RentSchedule
from app.models.transactions.transaction import Transaction
from app.services.rent.rent_allocation import AllocationResult


@dataclass(frozen=True)
class TenantAllocation:
    schedules: list[RentSchedule]
    charges: list[RentCharge]
    payments: list[Transaction]
    # Payment id -> the keep-overpayment choice stored for it under this tenant.
    choices: dict[uuid.UUID, RentKeptOverpayment]
    # Payments whose choice the allocation applied: the payment's amount is
    # still the one the choice was made for.
    applied_choices: frozenset[uuid.UUID]
    result: AllocationResult
