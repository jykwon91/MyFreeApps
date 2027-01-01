"""``seed-operator``: what it prints and the exit status, around the app's forced seed."""
from __future__ import annotations

import pytest

from platform_shared.cli.seed_operator_command import run_seed_operator
from platform_shared.core.operator_seed_outcome import OperatorSeedOutcome


class _Seed:
    def __init__(self, outcome: OperatorSeedOutcome) -> None:
        self.outcome = outcome
        self.calls: list[tuple[str, str]] = []

    async def __call__(self, email: str, hashed_password: str) -> OperatorSeedOutcome:
        self.calls.append((email, hashed_password))
        return self.outcome


async def test_a_created_operator_exits_zero(capsys: pytest.CaptureFixture[str]) -> None:
    seed = _Seed(OperatorSeedOutcome.CREATED)

    assert await run_seed_operator("owner@example.com", "$2b$hash", seed) == 0
    assert seed.calls == [("owner@example.com", "$2b$hash")]
    assert "starts empty" in capsys.readouterr().out


async def test_an_existing_account_exits_one(capsys: pytest.CaptureFixture[str]) -> None:
    assert await run_seed_operator("owner@example.com", "$2b$hash", _Seed(OperatorSeedOutcome.EMAIL_TAKEN)) == 1
    assert "already exists" in capsys.readouterr().out


@pytest.mark.parametrize(("email", "hashed"), [("", "$2b$hash"), ("owner@example.com", "")])
async def test_a_missing_setting_seeds_nothing(email: str, hashed: str, capsys: pytest.CaptureFixture[str]) -> None:
    seed = _Seed(OperatorSeedOutcome.CREATED)

    assert await run_seed_operator(email, hashed, seed) == 1
    assert seed.calls == []
    assert "must both be set" in capsys.readouterr().out
