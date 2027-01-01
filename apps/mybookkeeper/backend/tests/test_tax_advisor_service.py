"""Tests for tax_advisor_service — data assembly, response parsing, disclaimer."""
import json
import uuid
from contextlib import asynccontextmanager
from datetime import date
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch

import anthropic
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.organization import Organization
from app.models.properties.property import Property, PropertyType
from app.models.properties.property_classification import PropertyClassification
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.schemas.tax.tax_advisor import TaxAdvisorCachedResponse, TaxAdvisorResponse
from app.core.tax_advisor_disclaimer import HARDCODED_DISCLAIMER
from app.services.tax import tax_advisor_claude, tax_advisor_service
from app.services.tax.tax_advisor_response_parser import parse_advisor_response
from app.services.tax.tax_advisor_service import _assemble_tax_data


def _make_property(org: Organization, user: User, **kwargs) -> Property:
    defaults = dict(
        id=uuid.uuid4(),
        organization_id=org.id,
        user_id=user.id,
        name="Test Property",
        address="123 Test St",
        type=PropertyType.SHORT_TERM,
    )
    defaults.update(kwargs)
    return Property(**defaults)


def _make_transaction(org: Organization, user: User, **kwargs) -> Transaction:
    defaults = dict(
        id=uuid.uuid4(),
        organization_id=org.id,
        user_id=user.id,
        transaction_date=date(2025, 6, 15),
        tax_year=2025,
        amount=Decimal("500.00"),
        transaction_type="expense",
        category="maintenance",
        status="approved",
        tax_relevant=True,
    )
    defaults.update(kwargs)
    return Transaction(**defaults)


def _make_tax_return(org: Organization, tax_year: int = 2025) -> TaxReturn:
    return TaxReturn(
        id=uuid.uuid4(),
        organization_id=org.id,
        tax_year=tax_year,
        filing_status="single",
        needs_recompute=False,
    )


class TestParseAndValidate:
    def test_valid_json_returns_response(self) -> None:
        raw = json.dumps({
            "suggestions": [
                {
                    "id": "rule_1_unassigned",
                    "category": "expense_allocation",
                    "severity": "high",
                    "title": "3 unassigned expenses totaling $1,500",
                    "description": "You have 3 expenses worth $1,500 that aren't assigned to any property.",
                    "estimated_savings": 360,
                    "action": "Assign these expenses to the correct property.",
                    "irs_reference": "Schedule E",
                    "confidence": "high",
                    "affected_properties": None,
                    "affected_form": "Schedule E",
                },
            ],
            "disclaimer": "Some AI disclaimer we should ignore",
        })

        result = parse_advisor_response(raw)

        assert isinstance(result, TaxAdvisorResponse)
        assert len(result.suggestions) == 1
        assert result.suggestions[0].id == "rule_1_unassigned"
        assert result.suggestions[0].severity == "high"
        assert result.suggestions[0].estimated_savings == 360

    def test_disclaimer_is_hardcoded(self) -> None:
        raw = json.dumps({
            "suggestions": [],
            "disclaimer": "Claude's own disclaimer text that should be replaced",
        })

        result = parse_advisor_response(raw)

        assert result.disclaimer == HARDCODED_DISCLAIMER
        assert result.disclaimer != "Claude's own disclaimer text that should be replaced"

    def test_invalid_json_returns_fallback(self) -> None:
        raw = "This is not valid JSON at all"

        result = parse_advisor_response(raw)

        assert isinstance(result, TaxAdvisorResponse)
        assert len(result.suggestions) == 1
        assert result.suggestions[0].category == "data_quality"
        assert result.suggestions[0].id == "parse_error"
        assert result.disclaimer == HARDCODED_DISCLAIMER

    def test_strips_markdown_fences(self) -> None:
        raw = '```json\n{"suggestions": [{"id": "test", "category": "data_quality", "severity": "low", "title": "Test", "description": "Test desc", "action": "Do something", "confidence": "high"}], "disclaimer": ""}\n```'

        result = parse_advisor_response(raw)

        assert len(result.suggestions) == 1
        assert result.suggestions[0].id == "test"

    def test_skips_invalid_suggestions(self) -> None:
        raw = json.dumps({
            "suggestions": [
                {
                    "id": "valid_one",
                    "category": "data_quality",
                    "severity": "low",
                    "title": "Valid",
                    "description": "This is valid",
                    "action": "Do something",
                    "confidence": "high",
                },
                {
                    "missing_required": True,
                },
            ],
            "disclaimer": "",
        })

        result = parse_advisor_response(raw)

        assert len(result.suggestions) == 1
        assert result.suggestions[0].id == "valid_one"

    def test_empty_suggestions_allowed(self) -> None:
        raw = json.dumps({"suggestions": [], "disclaimer": ""})

        result = parse_advisor_response(raw)

        assert len(result.suggestions) == 0
        assert result.disclaimer == HARDCODED_DISCLAIMER


class TestAssembleTaxData:
    @pytest.mark.asyncio
    async def test_produces_expected_shape(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)

        prop = _make_property(test_org, test_user)
        db.add(prop)
        await db.flush()

        unassigned_txn = _make_transaction(
            test_org, test_user,
            property_id=None,
            amount=Decimal("200.00"),
        )
        db.add(unassigned_txn)
        await db.commit()

        @asynccontextmanager
        async def _fake():
            yield db

        with (
            patch("app.services.tax.tax_advisor_service.unit_of_work", _fake),
            patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake),
        ):
            data, _ = await _assemble_tax_data(db, tax_return)

        assert "tax_year" in data
        assert data["tax_year"] == 2025
        assert "filing_status" in data
        assert "properties" in data
        assert "schedule_e" in data
        assert "unassigned_expenses" in data
        assert "tax_forms" in data
        assert "reservation_summary" in data
        assert "summary" in data
        assert "known_issues" in data

        assert isinstance(data["properties"], list)
        assert len(data["properties"]) == 1
        assert data["properties"][0]["name"] == "Test Property"

    @pytest.mark.asyncio
    async def test_unassigned_expenses_loaded(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        await db.flush()

        txn1 = _make_transaction(
            test_org, test_user,
            property_id=None,
            amount=Decimal("150.00"),
            vendor="Vendor A",
        )
        txn2 = _make_transaction(
            test_org, test_user,
            property_id=None,
            amount=Decimal("250.00"),
            vendor="Vendor B",
        )
        db.add_all([txn1, txn2])
        await db.commit()

        @asynccontextmanager
        async def _fake():
            yield db

        with (
            patch("app.services.tax.tax_advisor_service.unit_of_work", _fake),
            patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake),
        ):
            data, _ = await _assemble_tax_data(db, tax_return)

        assert len(data["unassigned_expenses"]) == 2
        amounts = {e["amount"] for e in data["unassigned_expenses"]}
        assert 150.0 in amounts
        assert 250.0 in amounts

    @pytest.mark.asyncio
    async def test_empty_data_returns_all_keys(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        await db.commit()

        @asynccontextmanager
        async def _fake():
            yield db

        with (
            patch("app.services.tax.tax_advisor_service.unit_of_work", _fake),
            patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake),
        ):
            data, _ = await _assemble_tax_data(db, tax_return)

        assert data["properties"] == []
        assert data["schedule_e"] == []
        assert data["unassigned_expenses"] == []
        assert data["tax_forms"] == []
        assert data["reservation_summary"] == []
        assert data["summary"]["total_rental_revenue"] == 0.0
        assert data["summary"]["w2_wages"] == 0.0

    @pytest.mark.asyncio
    async def test_summary_computes_agi(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        await db.flush()

        prop = _make_property(test_org, test_user)
        db.add(prop)
        await db.flush()

        # Create a Schedule E instance with fields
        se_instance = TaxFormInstance(
            id=uuid.uuid4(),
            tax_return_id=tax_return.id,
            form_name="schedule_e",
            source_type="computed",
            property_id=prop.id,
            instance_label="123 Test St",
        )
        db.add(se_instance)
        await db.flush()

        income_field = TaxFormField(
            form_instance_id=se_instance.id,
            field_id="line_3",
            field_label="Rents received",
            value_numeric=Decimal("50000.00"),
            is_calculated=True,
        )
        expense_field = TaxFormField(
            form_instance_id=se_instance.id,
            field_id="line_20",
            field_label="Total expenses",
            value_numeric=Decimal("20000.00"),
            is_calculated=True,
        )
        db.add_all([income_field, expense_field])

        # Create a W-2 form instance
        w2_instance = TaxFormInstance(
            id=uuid.uuid4(),
            tax_return_id=tax_return.id,
            form_name="w2",
            source_type="extracted",
            instance_label="Test Employer",
        )
        db.add(w2_instance)
        await db.flush()

        w2_field = TaxFormField(
            form_instance_id=w2_instance.id,
            field_id="box_1",
            field_label="Wages",
            value_numeric=Decimal("75000.00"),
            is_calculated=False,
        )
        db.add(w2_field)
        await db.commit()

        @asynccontextmanager
        async def _fake():
            yield db

        with (
            patch("app.services.tax.tax_advisor_service.unit_of_work", _fake),
            patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake),
        ):
            data, _ = await _assemble_tax_data(db, tax_return)

        assert data["summary"]["w2_wages"] == 75000.0
        assert data["summary"]["total_rental_revenue"] == 50000.0
        assert data["summary"]["total_rental_expenses"] == 20000.0
        assert data["summary"]["net_rental_income"] == 30000.0
        # AGI = W2 wages + rental revenue - rental expenses
        assert data["summary"]["agi_estimate"] == 105000.0


class TestGenerateAdviceIntegration:
    @pytest.mark.asyncio
    async def test_full_flow_with_mocked_claude(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        await db.commit()

        mock_response = MagicMock()
        mock_response.content = [anthropic.types.TextBlock(type="text", text=json.dumps({
            "suggestions": [
                {
                    "id": "rule_empty_data",
                    "category": "data_quality",
                    "severity": "medium",
                    "title": "No properties or transactions found",
                    "description": "Your tax return has no properties or transactions. Add data to get meaningful advice.",
                    "action": "Upload documents or add properties.",
                    "confidence": "high",
                },
            ],
            "disclaimer": "AI disclaimer",
        }))]
        mock_response.usage = MagicMock()
        mock_response.usage.input_tokens = 1000
        mock_response.usage.output_tokens = 500

        from app.services.tax import tax_advisor_claude, tax_advisor_service

        @asynccontextmanager
        async def _fake():
            yield db

        with (
            patch("app.services.tax.tax_advisor_service.unit_of_work", _fake),
            patch("app.services.tax.tax_advisor_service.AsyncSessionLocal", _fake),
            patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake),
            patch.object(
                tax_advisor_claude, "_create_with_backoff",
                new_callable=AsyncMock, return_value=mock_response,
            ),
        ):
            result = await tax_advisor_service.generate_advice(
                test_org.id, tax_return.id, test_user.id,
            )

        assert isinstance(result, TaxAdvisorCachedResponse)
        assert result.disclaimer == HARDCODED_DISCLAIMER
        assert len(result.suggestions) == 1
        assert result.suggestions[0].category == "data_quality"
        assert result.model_version == "claude-sonnet-4-6"
        assert result.generated_at is not None

    @pytest.mark.asyncio
    async def test_empty_reply_reads_as_unreadable_not_index_error(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        # Indexing an empty content list raised "list index out of range",
        # which the generate route's LookupError handler sent back as a 404.
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        await db.commit()

        mock_response = MagicMock()
        mock_response.content = []
        mock_response.usage = None

        @asynccontextmanager
        async def _fake():
            yield db

        with (
            patch("app.services.tax.tax_advisor_service.unit_of_work", _fake),
            patch("app.services.tax.tax_advisor_service.AsyncSessionLocal", _fake),
            patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake),
            patch.object(
                tax_advisor_claude, "_create_with_backoff",
                new_callable=AsyncMock, return_value=mock_response,
            ),
        ):
            result = await tax_advisor_service.generate_advice(
                test_org.id, tax_return.id, test_user.id,
            )

        assert [s.title for s in result.suggestions] == ["Unable to analyze tax data"]


_STREET = "106 Test Example"
_FULL_ADDRESS = "Unit 2, 106 Test Example, Testville, TX 78701"


async def _generate_and_capture(
    db: AsyncSession, test_user: User, test_org: Organization,
    tax_return: TaxReturn, reply: dict[str, object] | None = None,
) -> tuple[str, TaxAdvisorCachedResponse]:
    """Run generate_advice with Claude mocked; return the text it was sent."""
    mock_response = MagicMock()
    mock_response.content = (
        [anthropic.types.TextBlock(type="text", text=json.dumps(reply))] if reply else []
    )
    mock_response.usage = None
    create = AsyncMock(return_value=mock_response)

    @asynccontextmanager
    async def _fake():
        yield db

    with (
        patch("app.services.tax.tax_advisor_service.unit_of_work", _fake),
        patch("app.services.tax.tax_advisor_service.AsyncSessionLocal", _fake),
        patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake),
        patch.object(tax_advisor_claude, "_create_with_backoff", create),
    ):
        result = await tax_advisor_service.generate_advice(
            test_org.id, tax_return.id, test_user.id,
        )
    return create.await_args.kwargs["messages"][0]["content"], result


def _form(tax_return: TaxReturn, form_name: str, **kwargs: object) -> TaxFormInstance:
    return TaxFormInstance(
        id=uuid.uuid4(), tax_return_id=tax_return.id, form_name=form_name,
        source_type=kwargs.pop("source_type", "extracted"), **kwargs,
    )


def _numeric(form: TaxFormInstance, field_id: str, value: str) -> TaxFormField:
    return TaxFormField(
        id=uuid.uuid4(), form_instance_id=form.id, field_id=field_id,
        field_label=field_id, value_numeric=Decimal(value),
    )


def _text(form: TaxFormInstance, field_id: str, value: str) -> TaxFormField:
    return TaxFormField(
        id=uuid.uuid4(), form_instance_id=form.id, field_id=field_id,
        field_label=field_id, value_text=value,
    )


class TestPayloadSentToClaude:
    """The exact text handed to the Claude client holds no identifiers."""

    @pytest.mark.asyncio
    async def test_no_identifiers_reach_the_client_and_advice_data_does(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        db.add(_make_property(
            test_org, test_user, name="Test Property 1",
            address="100 Test St, Testville, TX 78701",
        ))
        db.add(_make_transaction(
            test_org, test_user, property_id=None, amount=Decimal("321.00"),
            vendor="Test Plumber 000-00-1234", description="invoice for 000000000",
        ))
        await db.flush()
        form = _form(tax_return, "1099_nec", issuer_name="Test Payer LLC", issuer_ein="00-0000000")
        db.add(form)
        await db.flush()
        db.add_all([
            _text(form, "recipient_tin", "000-00-5678"),
            _text(form, "employee_ssn", "000-00-4321"),
            _text(form, "issuer_ein", "00-0000000"),
            _numeric(form, "box_1", "4567.00"),
        ])
        await db.commit()

        sent, _ = await _generate_and_capture(db, test_user, test_org, tax_return)

        for identifier in ("000-00-1234", "000-00-5678", "000-00-4321", "00-0000000",
                           "000000000", "100 Test St", "recipient_tin", "employee_ssn",
                           "issuer_ein"):
            assert identifier not in sent
        for kept in ("Test Property 1", "Testville, TX 78701", "321.0", "4567.0",
                     "Test Payer LLC", "Test Plumber", "2025", "short_term"):
            assert kept in sent

    @pytest.mark.asyncio
    async def test_street_address_names_and_labels_never_reach_the_client(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        prop = _make_property(
            test_org, test_user, name=_STREET, address=_FULL_ADDRESS,
            classification=PropertyClassification.INVESTMENT, personal_use_days=30,
        )
        db.add(prop)
        await db.flush()
        db.add(_make_transaction(
            test_org, test_user, property_id=None, description=f"roof at {_FULL_ADDRESS}",
        ))
        db.add(_make_transaction(
            test_org, test_user, property_id=None, description=f"gutters at {_STREET}",
        ))
        schedule_e = _form(
            tax_return, "schedule_e", source_type="computed",
            property_id=prop.id, instance_label=_FULL_ADDRESS,
        )
        first_k = _form(
            tax_return, "1099_k", issuer_name="Test Platform", issuer_ein="00-0000000",
            instance_label=_FULL_ADDRESS,
        )
        second_k = _form(
            tax_return, "1099_k", issuer_name="Test Platform", issuer_ein="00-0000000",
        )
        mortgage = _form(tax_return, "1098")
        other = _form(tax_return, "1099_nec")
        computed = _form(
            tax_return, "form_4562", source_type="computed", issuer_name="Computed Only Marker",
        )
        db.add_all([schedule_e, first_k, second_k, mortgage, other, computed])
        await db.flush()
        db.add_all([
            _numeric(schedule_e, "line_3", "900.00"),
            _numeric(first_k, "box_1a", "7000.00"),
            _numeric(first_k, "box_7", "9876543"),
            _text(mortgage, "box_8", f"{_STREET}, Testville, TX 78701"),
            _numeric(mortgage, "box_1", "800.00"),
            _numeric(other, "box_6", "5551234567"),
            _text(other, "recipient_name", "Test Person"),
            _numeric(other, "control_number", "424242"),
        ])
        await db.commit()

        sent, _ = await _generate_and_capture(db, test_user, test_org, tax_return)

        for leaked in (_STREET, "Unit 2", "00-0000000", "9876543", "5551234567",
                       "Test Person", "424242", "recipient_name", "control_number"):
            assert leaked not in sent, leaked
        assert "Computed Only Marker" not in sent
        assert "gutters at Property 1" in sent
        for kept in ("Property 1", "Testville, TX 78701", "900.0", "7000.0", "800.0",
                     "Test Platform", "Possible duplicate: EIN [redacted]",
                     "personal use days"):
            assert kept in sent, kept

    @pytest.mark.asyncio
    async def test_reply_naming_an_alias_is_restored_to_the_real_name(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        db.add(_make_property(test_org, test_user, name=_STREET, address=_FULL_ADDRESS))
        await db.commit()
        reply = {"suggestions": [{
            "id": "rule_9", "category": "deduction_gap", "severity": "low",
            "title": "Review Property 1", "description": "Property 1 looks fine",
            "action": "Nothing to do for Property 1", "confidence": "high",
            "affected_properties": ["Property 1"],
        }], "disclaimer": ""}

        sent, result = await _generate_and_capture(db, test_user, test_org, tax_return, reply)

        assert _STREET not in sent
        suggestion = result.suggestions[0]
        assert suggestion.affected_properties == [_STREET]
        assert suggestion.title == f"Review {_STREET}"


class TestInactivePropertiesAndAliases:
    @pytest.mark.asyncio
    async def test_a_sold_propertys_address_never_reaches_the_client(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        sold = _make_property(
            test_org, test_user, name="Sold Test House", address=_FULL_ADDRESS, is_active=False,
        )
        db.add(sold)
        await db.flush()
        db.add(_make_transaction(
            test_org, test_user, property_id=None, description=f"final repair at {_STREET}",
        ))
        db.add(_form(
            tax_return, "schedule_e", source_type="computed",
            property_id=sold.id, instance_label=_FULL_ADDRESS,
        ))
        await db.commit()

        sent, _ = await _generate_and_capture(db, test_user, test_org, tax_return)

        assert _STREET not in sent
        assert "final repair at Sold Test House" in sent

    @pytest.mark.asyncio
    async def test_aliases_come_back_from_the_same_load_as_the_payload(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        db.add(_make_property(test_org, test_user, name=_STREET, address=_FULL_ADDRESS))
        await db.commit()

        @asynccontextmanager
        async def _fake():
            yield db

        with patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake):
            payload, aliases = await _assemble_tax_data(db, tax_return)

        assert aliases == {payload["properties"][0]["name"]: _STREET}

    @pytest.mark.asyncio
    async def test_a_deactivated_property_is_listed_as_inactive(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        tax_return = _make_tax_return(test_org)
        db.add(tax_return)
        db.add(_make_property(
            test_org, test_user, name="Sold Test House", address=_FULL_ADDRESS, is_active=False,
        ))
        await db.commit()

        @asynccontextmanager
        async def _fake():
            yield db

        with patch("app.services.tax.tax_validation.AsyncSessionLocal", _fake):
            payload, _ = await _assemble_tax_data(db, tax_return)

        assert [p["is_active"] for p in payload["properties"]] == [False]
