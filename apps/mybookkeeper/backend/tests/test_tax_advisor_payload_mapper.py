"""The tax advisor's payload mapper: identifiers never reach Claude."""
import uuid
from datetime import date
from decimal import Decimal

from app.mappers import tax_advisor_payload_mapper as mapper
from app.models.properties.property import Property, PropertyType
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.transactions.transaction import Transaction


def _field(field_id: str, **values: object) -> TaxFormField:
    return TaxFormField(field_id=field_id, field_label=field_id, **values)


def _instance(fields: list[TaxFormField], **kwargs: object) -> TaxFormInstance:
    inst = TaxFormInstance(form_name="1099_nec", source_type="extracted", **kwargs)
    inst.fields = fields
    return inst


class TestScrubText:
    def test_none_stays_none(self) -> None:
        assert mapper.scrub_text(None) is None

    def test_ssn_shape_is_rewritten(self) -> None:
        out = mapper.scrub_text("paid Test Person 000-00-1234 for repairs")
        assert out == "paid Test Person ***-**-1234 for repairs"

    def test_nine_digit_run_is_rewritten(self) -> None:
        assert mapper.scrub_text("EIN 000000000 filed") == "EIN *****0000 filed"

    def test_plain_text_is_unchanged(self) -> None:
        assert mapper.scrub_text("Test Hardware Store") == "Test Hardware Store"


class TestPropertyData:
    def _prop(self, **kwargs: object) -> Property:
        defaults: dict[str, object] = dict(
            id=uuid.uuid4(), name="Test Property 1",
            address="100 Test St, Testville, TX 78701",
            type=PropertyType.SHORT_TERM,
            purchase_price=Decimal("250000"), personal_use_days=7,
        )
        defaults.update(kwargs)
        return Property(**defaults)

    def test_street_is_dropped_and_location_kept(self) -> None:
        data = mapper.to_property_data(self._prop())
        assert data["location"] == "Testville, TX 78701"
        assert "100 Test St" not in str(data)
        assert "address" not in data

    def test_unparseable_address_gives_no_location(self) -> None:
        data = mapper.to_property_data(self._prop(address="100 Test St"))
        assert data["location"] is None

    def test_name_is_scrubbed(self) -> None:
        data = mapper.to_property_data(self._prop(name="Test Duplex 000-00-1234"))
        assert data["name"] == "Test Duplex ***-**-1234"

    def test_non_pii_fields_survive(self) -> None:
        data = mapper.to_property_data(self._prop())
        assert data["name"] == "Test Property 1"
        assert data["type"] == "short_term"
        assert data["purchase_price"] == 250000.0
        assert data["personal_use_days"] == 7


class TestUnassignedExpense:
    def test_ssn_in_vendor_and_description_is_masked(self) -> None:
        txn = Transaction(
            id=uuid.uuid4(), transaction_date=date(2025, 6, 1), amount=Decimal("90.00"),
            vendor="Test Plumber 000-00-1234", description="acct 000000000 repair",
            category="repairs", is_capital_improvement=False,
        )
        data = mapper.to_unassigned_expense(txn)
        assert data["vendor"] == "Test Plumber ***-**-1234"
        assert data["description"] == "acct *****0000 repair"
        assert data["amount"] == 90.0
        assert data["category"] == "repairs"


class TestTaxFormEntry:
    def test_pii_fields_are_dropped_not_masked(self) -> None:
        inst = _instance([
            _field("recipient_tin", value_text="000-00-1234"),
            _field("employee_ssn", value_text="000-00-5678"),
            _field("issuer_ein", value_text="00-0000000"),
            _field("account_number", value_text="000000000123"),
            _field("box_1", value_numeric=Decimal("1200.50")),
        ])
        fields = mapper.to_tax_form_entry(inst)["fields"]
        assert fields == {"box_1": 1200.5}

    def test_issuer_ein_column_is_not_sent(self) -> None:
        inst = _instance([], issuer_ein="00-0000000", issuer_name="Test Payer LLC")
        entry = mapper.to_tax_form_entry(inst)
        assert "issuer_ein" not in entry
        assert entry["issuer_name"] == "Test Payer LLC"

    def test_ssn_in_free_text_field_is_masked(self) -> None:
        inst = _instance([_field("box_14", value_text="note 000-00-1234")])
        assert mapper.to_tax_form_entry(inst)["fields"] == {"box_14": "note ***-**-1234"}

    def test_names_and_labels_are_scrubbed(self) -> None:
        inst = _instance([], issuer_name="Test Payer 000-00-1234", instance_label="Unit 000000000")
        entry = mapper.to_tax_form_entry(inst)
        assert entry["issuer_name"] == "Test Payer ***-**-1234"
        assert entry["instance_label"] == "Unit *****0000"

    def test_numeric_text_and_boolean_values_survive(self) -> None:
        inst = _instance([
            _field("box_1", value_numeric=Decimal("0")),
            _field("box_15_state", value_text="TX"),
            _field("flag", value_boolean=False),
        ])
        assert mapper.to_tax_form_entry(inst)["fields"] == {
            "box_1": 0.0, "box_15_state": "TX", "flag": False,
        }


class TestKnownIssue:
    def test_message_is_scrubbed(self) -> None:
        issue = mapper.to_known_issue("warning", "w2", "ssn", "SSN 000-00-1234 mismatch")
        assert issue["message"] == "SSN ***-**-1234 mismatch"
        assert issue["form_name"] == "w2"
