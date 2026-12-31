import logging
import uuid
from contextlib import asynccontextmanager
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.organization.organization import Organization
from app.models.tax.tax_return import TaxReturn
from app.models.user.user import User
from app.repositories import tax_form_repo, tax_return_repo
from app.services.extraction import document_extraction_service
from app.services.tax.tax_extraction_service import (
    is_tax_source_document,
    process_tax_document,
)


class TestIsTaxSourceDocument:
    def test_recognizes_tax_forms(self) -> None:
        for form_type in ["w2", "1099_int", "1099_div", "1099_b", "1099_k",
                          "1099_misc", "1099_nec", "1099_r", "1098", "k1"]:
            assert is_tax_source_document(form_type) is True

    def test_rejects_non_tax_types(self) -> None:
        for doc_type in ["invoice", "statement", "lease", "tax_form", "other", "1040"]:
            assert is_tax_source_document(doc_type) is False


class TestProcessTaxDocument:
    @pytest.mark.asyncio
    async def test_creates_return_instance_fields(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        doc_id = uuid.uuid4()
        ext_id = uuid.uuid4()

        instance = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=doc_id,
            extraction_id=ext_id,
            document_type="w2",
            tax_form_data={
                "issuer_ein": "12-3456789",
                "issuer_name": "Acme Corp",
                "tax_year": 2025,
                "fields": {
                    "box_1": 75000.00,
                    "box_2": 12500.00,
                },
            },
        )

        assert instance.form_name == "w2"
        assert instance.source_type == "extracted"
        assert instance.issuer_ein == "12-3456789"
        assert instance.issuer_name == "Acme Corp"
        assert instance.document_id == doc_id
        assert instance.extraction_id == ext_id

        returns = await tax_return_repo.list_by_org(db, test_org.id)
        assert len(returns) == 1
        assert returns[0].tax_year == 2025
        assert returns[0].needs_recompute is True

        fields = await tax_form_repo.get_fields(db, instance.id)
        assert len(fields) == 2
        field_map = {f.field_id: f for f in fields}
        assert field_map["box_1"].value_numeric == Decimal("75000")
        assert field_map["box_2"].value_numeric == Decimal("12500")
        assert field_map["box_1"].field_label == "Wages, tips, other compensation"
        assert field_map["box_2"].field_label == "Federal income tax withheld"

    @pytest.mark.asyncio
    async def test_reuses_existing_tax_return(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        existing = await tax_return_repo.get_or_create_for_year(
            db, test_org.id, 2025,
        )
        await db.commit()

        await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="1099_int",
            tax_form_data={
                "issuer_ein": "98-7654321",
                "issuer_name": "Big Bank",
                "tax_year": 2025,
                "fields": {"box_1": 500.00},
            },
        )

        returns = await tax_return_repo.list_by_org(db, test_org.id)
        assert len(returns) == 1
        assert returns[0].id == existing.id

    @pytest.mark.asyncio
    async def test_creates_field_sources(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        instance = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="1098",
            tax_form_data={
                "issuer_name": "Chase Mortgage",
                "tax_year": 2025,
                "fields": {"box_1": 15000.00},
            },
        )

        fields = await tax_form_repo.get_fields(db, instance.id)
        assert len(fields) == 1
        field = fields[0]
        assert field.field_label == "Mortgage interest received from payer(s)/borrower(s)"
        assert field.confidence == "high"

    @pytest.mark.asyncio
    async def test_handles_text_fields(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        instance = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="w2",
            tax_form_data={
                "issuer_name": "Acme Corp",
                "tax_year": 2025,
                "fields": {
                    "box_1": 75000.00,
                    "box_15_state": "TX",
                },
            },
        )

        fields = await tax_form_repo.get_fields(db, instance.id)
        field_map = {f.field_id: f for f in fields}
        assert field_map["box_15_state"].value_text == "TX"
        assert field_map["box_15_state"].value_numeric is None

    @pytest.mark.asyncio
    async def test_skips_none_values(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        instance = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="w2",
            tax_form_data={
                "issuer_name": "Acme Corp",
                "tax_year": 2025,
                "fields": {
                    "box_1": 75000.00,
                    "box_7": None,
                },
            },
        )

        fields = await tax_form_repo.get_fields(db, instance.id)
        field_ids = [f.field_id for f in fields]
        assert "box_1" in field_ids
        assert "box_7" not in field_ids

    @pytest.mark.asyncio
    async def test_raises_on_missing_tax_year(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        with pytest.raises(ValueError, match="tax_year"):
            await process_tax_document(
                db,
                organization_id=test_org.id,
                document_id=uuid.uuid4(),
                extraction_id=uuid.uuid4(),
                document_type="w2",
                tax_form_data={
                    "issuer_name": "Acme Corp",
                    "fields": {"box_1": 75000.00},
                },
            )

    @pytest.mark.asyncio
    async def test_reextracting_same_1099_misc_document_updates_existing_instance(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        """Re-extracting the same document should update, not create a duplicate."""
        doc_id = uuid.uuid4()
        form_data = {
            "issuer_ein": "87-1674733",
            "issuer_name": "Vello LLC",
            "tax_year": 2025,
            "fields": {"box_1": 45724.88},
        }

        first = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=doc_id,
            extraction_id=uuid.uuid4(),
            document_type="1099_misc",
            tax_form_data=form_data,
        )

        second = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=doc_id,
            extraction_id=uuid.uuid4(),
            document_type="1099_misc",
            tax_form_data=form_data,
        )

        assert second.id == first.id

        tax_return = (await tax_return_repo.list_by_org(db, test_org.id))[0]
        instances = await tax_form_repo.list_instances(db, tax_return.id)
        misc_instances = [i for i in instances if i.form_name == "1099_misc"]
        assert len(misc_instances) == 1

    @pytest.mark.asyncio
    async def test_same_ein_different_documents_creates_separate_instances(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        """Two documents with the same EIN (e.g., two 1098s from same lender) create separate instances."""
        form_data = {
            "issuer_ein": "74-1260543",
            "issuer_name": "Texas Dow Credit Union",
            "tax_year": 2025,
            "fields": {"box_1": 12500.00},
        }

        first = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="1098",
            tax_form_data=form_data,
        )

        second = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="1098",
            tax_form_data=form_data,
        )

        assert second.id != first.id

        tax_return = (await tax_return_repo.list_by_org(db, test_org.id))[0]
        instances = await tax_form_repo.list_instances(db, tax_return.id)
        mortgage_instances = [i for i in instances if i.form_name == "1098"]
        assert len(mortgage_instances) == 2

    @pytest.mark.asyncio
    async def test_dedup_same_document_returns_existing_instance(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        """Re-extracting the same document should not create a duplicate instance."""
        doc_id = uuid.uuid4()

        first = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=doc_id,
            extraction_id=uuid.uuid4(),
            document_type="w2",
            tax_form_data={
                "issuer_name": "Acme Corp",
                "tax_year": 2025,
                "fields": {"box_1": 75000.00},
            },
        )

        second = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=doc_id,
            extraction_id=uuid.uuid4(),
            document_type="w2",
            tax_form_data={
                "issuer_name": "Acme Corp",
                "tax_year": 2025,
                "fields": {"box_1": 80000.00},
            },
        )

        assert second.id == first.id

    @pytest.mark.asyncio
    async def test_dedup_skip_does_not_log_the_issuer_ein(
        self,
        db: AsyncSession,
        test_user: User,
        test_org: Organization,
        caplog: pytest.LogCaptureFixture,
    ) -> None:
        """A tax id is PII: the skip log names the instance id, never the EIN."""
        doc_id = uuid.uuid4()
        ein = "12-3456789"
        form_data = {
            "issuer_name": "Acme Corp",
            "issuer_ein": ein,
            "tax_year": 2025,
            "fields": {"box_1": 75000.00},
        }
        first = await process_tax_document(
            db, organization_id=test_org.id, document_id=doc_id,
            extraction_id=uuid.uuid4(), document_type="w2", tax_form_data=form_data,
        )

        with caplog.at_level(logging.DEBUG):
            await process_tax_document(
                db, organization_id=test_org.id, document_id=doc_id,
                extraction_id=uuid.uuid4(), document_type="w2", tax_form_data=form_data,
            )

        skip_logs = [r.getMessage() for r in caplog.records if "duplicate" in r.getMessage()]
        assert len(skip_logs) == 1
        assert str(first.id) in skip_logs[0]
        assert ein not in caplog.text
        assert "123456789" not in caplog.text

    @pytest.mark.asyncio
    async def test_different_ein_creates_separate_instances(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        """Different EINs for the same form type should create separate instances."""
        first = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="1099_misc",
            tax_form_data={
                "issuer_ein": "11-1111111",
                "issuer_name": "Company A",
                "tax_year": 2025,
                "fields": {"box_1": 1000.00},
            },
        )

        second = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="1099_misc",
            tax_form_data={
                "issuer_ein": "22-2222222",
                "issuer_name": "Company B",
                "tax_year": 2025,
                "fields": {"box_1": 2000.00},
            },
        )

        assert second.id != first.id

    @pytest.mark.asyncio
    async def test_no_ein_no_doc_id_creates_new_instance(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        """Without EIN or document_id, dedup can't match — creates new instance each time."""
        first = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=None,
            extraction_id=None,
            document_type="w2",
            tax_form_data={
                "issuer_name": "Unknown Employer",
                "tax_year": 2025,
                "fields": {"box_1": 50000.00},
            },
        )

        second = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=None,
            extraction_id=None,
            document_type="w2",
            tax_form_data={
                "issuer_name": "Unknown Employer",
                "tax_year": 2025,
                "fields": {"box_1": 50000.00},
            },
        )

        assert second.id != first.id

    @pytest.mark.asyncio
    async def test_delete_instance_removes_fields_via_cascade(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        """Deleting an instance should cascade-delete its fields."""
        instance = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="w2",
            tax_form_data={
                "issuer_name": "Delete Me Corp",
                "tax_year": 2025,
                "fields": {"box_1": 10000.00, "box_2": 2000.00},
            },
        )

        fields_before = await tax_form_repo.get_fields(db, instance.id)
        assert len(fields_before) == 2

        await tax_form_repo.delete_instance(db, instance)

        remaining = await tax_form_repo.get_instance(db, instance.id)
        assert remaining is None

    @pytest.mark.asyncio
    async def test_unknown_field_uses_field_id_as_label(
        self, db: AsyncSession, test_user: User, test_org: Organization
    ) -> None:
        instance = await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="w2",
            tax_form_data={
                "issuer_name": "Acme Corp",
                "tax_year": 2025,
                "fields": {"custom_field": 100.00},
            },
        )

        fields = await tax_form_repo.get_fields(db, instance.id)
        assert len(fields) == 1
        assert fields[0].field_id == "custom_field"
        assert fields[0].field_label == "custom_field"


async def _extract(
    db: AsyncSession, org: Organization, form: str, fields: dict[str, object],
) -> dict:
    instance = await process_tax_document(
        db,
        organization_id=org.id,
        document_id=uuid.uuid4(),
        extraction_id=uuid.uuid4(),
        document_type=form,
        tax_form_data={"issuer_name": "Payer", "tax_year": 2025, "fields": fields},
    )
    return {f.field_id: f for f in await tax_form_repo.get_fields(db, instance.id)}


class TestExtractionColumnChoice:
    @pytest.mark.asyncio
    async def test_checkbox_is_stored_as_bool_not_one(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        fields = await _extract(
            db, test_org, "w2", {"box_13_retirement": True, "box_13_sick_pay": False},
        )
        assert fields["box_13_retirement"].value_boolean is True
        assert fields["box_13_retirement"].value_numeric is None
        assert fields["box_13_sick_pay"].value_boolean is False

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "field_id",
        ["recipient_tin", "employee_ssn", "employer_ein", "lender_tin", "issuer_tin", "account_number"],
    )
    async def test_pii_is_text_with_leading_zero(
        self, db: AsyncSession, test_user: User, test_org: Organization, field_id: str,
    ) -> None:
        fields = await _extract(db, test_org, "1099_int", {field_id: "012345678"})
        assert fields[field_id].value_text == "012345678"
        assert fields[field_id].value_numeric is None

    @pytest.mark.asyncio
    async def test_numeric_pii_is_stored_as_text(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        fields = await _extract(db, test_org, "1099_int", {"recipient_tin": 123456789})
        assert fields["recipient_tin"].value_text == "123456789"
        assert fields["recipient_tin"].value_numeric is None

    @pytest.mark.asyncio
    async def test_structured_value_is_stored_as_json(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        fields = await _extract(db, test_org, "w2", {"box_14": {"a": 1}})
        assert fields["box_14"].value_text == '{"a": 1}'

    @pytest.mark.asyncio
    async def test_other_values_keep_inference(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        fields = await _extract(
            db, test_org, "1099_r", {"box_1": "1500.50", "box_7": "7", "box_8": "note"},
        )
        assert fields["box_1"].value_numeric == Decimal("1500.50")
        assert fields["box_7"].value_numeric == Decimal("7")
        assert fields["box_8"].value_text == "note"


class TestFiledReturnIsNotFlaggedOrRecomputedAutomatically:
    @pytest.mark.asyncio
    async def test_extraction_into_a_filed_year_does_not_flag_it(
        self, db: AsyncSession, test_org: Organization,
    ) -> None:
        filed = TaxReturn(organization_id=test_org.id, tax_year=2024, status="filed", needs_recompute=False)
        db.add(filed)
        await db.commit()

        await process_tax_document(
            db,
            organization_id=test_org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="w2",
            tax_form_data={"issuer_ein": "12-3456789", "issuer_name": "Acme", "tax_year": 2024, "fields": {"box_1": 1.0}},
        )
        await db.refresh(filed)

        assert filed.needs_recompute is False

    @pytest.mark.asyncio
    async def test_post_extraction_recompute_skips_filed_but_runs_unfiled(
        self, db: AsyncSession, test_org: Organization,
    ) -> None:
        draft = TaxReturn(organization_id=test_org.id, tax_year=2025, needs_recompute=True)
        filed = TaxReturn(organization_id=test_org.id, tax_year=2024, status="filed", needs_recompute=True)
        db.add_all([draft, filed])
        await db.commit()

        @asynccontextmanager
        async def _session():
            yield db

        recompute = AsyncMock()
        with (
            patch.object(document_extraction_service, "AsyncSessionLocal", _session),
            patch.object(document_extraction_service, "recompute_tax_return", recompute),
        ):
            await document_extraction_service.recompute_stale_unfiled_returns(test_org.id)

        recompute.assert_awaited_once_with(test_org.id, draft.id)


class TestExtractionStoresFieldStatuses:
    """Extraction saves each field's validation status itself, with no recompute or override."""

    @staticmethod
    async def _extract_w2(db: AsyncSession, org: Organization, tax_year: int, wages: float):
        return await process_tax_document(
            db,
            organization_id=org.id,
            document_id=uuid.uuid4(),
            extraction_id=uuid.uuid4(),
            document_type="w2",
            tax_form_data={"issuer_name": "Acme", "tax_year": tax_year, "fields": {"box_1": wages}},
        )

    @staticmethod
    async def _stored_fields(db: AsyncSession, instance_id: uuid.UUID) -> dict:
        await db.commit()
        db.expire_all()
        return {f.field_id: f for f in await tax_form_repo.get_fields(db, instance_id)}

    @pytest.mark.asyncio
    async def test_new_form_fields_have_a_stored_status(
        self, db: AsyncSession, test_org: Organization,
    ) -> None:
        instance = await self._extract_w2(db, test_org, 2025, 50000.0)

        fields = await self._stored_fields(db, instance.id)

        assert fields["box_1"].validation_status == "valid"

    @pytest.mark.asyncio
    async def test_new_form_restates_the_other_forms_it_affects(
        self, db: AsyncSession, test_org: Organization,
    ) -> None:
        tax_return = await tax_return_repo.get_or_create_for_year(db, test_org.id, 2025)
        form_1040 = await tax_return_repo.upsert_form_instance(db, tax_return.id, "1040", "computed")
        line_1a = await tax_return_repo.upsert_field(
            db, form_1040.id, "line_1a", "Wages", value_numeric=Decimal(45000),
        )
        await db.commit()

        await self._extract_w2(db, test_org, 2025, 50000.0)

        stored = await self._stored_fields(db, form_1040.id)
        assert stored["line_1a"].id == line_1a.id
        assert stored["line_1a"].validation_status == "error"
        assert "does not match" in stored["line_1a"].validation_message

    @pytest.mark.asyncio
    async def test_a_filed_year_gets_statuses_without_being_recomputed(
        self, db: AsyncSession, test_org: Organization,
    ) -> None:
        db.add(TaxReturn(organization_id=test_org.id, tax_year=2024, status="filed", needs_recompute=False))
        await db.commit()

        instance = await self._extract_w2(db, test_org, 2024, 1.0)

        fields = await self._stored_fields(db, instance.id)
        assert fields["box_1"].validation_status == "valid"
