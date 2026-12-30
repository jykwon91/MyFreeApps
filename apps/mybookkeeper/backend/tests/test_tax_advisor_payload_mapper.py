"""The tax advisor's payload mapper: identifiers never reach Claude."""
import uuid
from datetime import date
from decimal import Decimal

from app.mappers import tax_advisor_payload_mapper as mapper
from app.models.properties.property import Property, PropertyType
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.transactions.transaction import Transaction
from app.schemas.tax.tax_advisor import TaxAdvisorResponse, TaxSuggestion


def _field(field_id: str, **values: object) -> TaxFormField:
    return TaxFormField(field_id=field_id, field_label=field_id, **values)


def _instance(
    fields: list[TaxFormField], form_name: str = "1099_nec", **kwargs: object,
) -> TaxFormInstance:
    inst = TaxFormInstance(form_name=form_name, source_type="extracted", **kwargs)
    inst.fields = fields
    return inst


def _prop(**kwargs: object) -> Property:
    defaults: dict[str, object] = dict(
        id=uuid.uuid4(), name="Test Property 1",
        address="100 Test St, Testville, TX 78701",
        type=PropertyType.SHORT_TERM,
        purchase_price=Decimal("250000"), personal_use_days=7,
    )
    defaults.update(kwargs)
    return Property(**defaults)


class TestScrubText:
    def test_none_stays_none(self) -> None:
        assert mapper.scrub_text(None) is None

    def test_identifier_shapes_are_fully_redacted(self) -> None:
        out = mapper.scrub_text("SSN 000-00-1234 EIN 00-0000000 acct 000000000123")
        assert out == "SSN [redacted] EIN [redacted] acct [redacted]"

    def test_plain_text_and_amounts_are_unchanged(self) -> None:
        text = "Test Hardware Store paid $12,345.67 on 2025-06-15"
        assert mapper.scrub_text(text) == text

    def test_address_is_replaced_by_the_property_name(self) -> None:
        out = mapper.scrub_text(
            "Fix at 100 test st, Testville, TX 78701", (("100 Test St, Testville, TX 78701", "Property 1"),),
        )
        assert out == "Fix at Property 1"


class TestPropertyNames:
    def test_named_property_keeps_its_name(self) -> None:
        prop = _prop()
        assert mapper.advisor_property_names([prop])[prop.id] == "Test Property 1"

    def test_house_number_name_gets_an_alias(self) -> None:
        prop = _prop(name="6738 Test Peerless")
        assert mapper.advisor_property_names([prop])[prop.id] == "Property 1"

    def test_name_equal_to_the_street_gets_an_alias(self) -> None:
        prop = _prop(name="Test Plaza", address="Test Plaza, Testville, TX 78701")
        assert mapper.advisor_property_names([prop])[prop.id] == "Property 1"

    def test_name_with_an_identifier_is_redacted(self) -> None:
        prop = _prop(name="Test Duplex 000-00-1234")
        assert mapper.advisor_property_names([prop])[prop.id] == "Test Duplex [redacted]"

    def test_aliases_follow_id_order(self) -> None:
        low = _prop(id=uuid.UUID(int=1), name="1 Test Low St")
        high = _prop(id=uuid.UUID(int=2), name="2 Test High St")
        names = mapper.advisor_property_names([high, low])
        assert (names[low.id], names[high.id]) == ("Property 1", "Property 2")

    def test_replacements_cover_address_street_and_aliased_name(self) -> None:
        prop = _prop(name="100 Test St", address="Unit 2, 100 Test St, Testville, TX 78701")
        names = mapper.advisor_property_names([prop])
        text = mapper.scrub_text(
            "Unit 2, 100 Test St, Testville, TX 78701 / 100 Test St",
            mapper.property_text_replacements([prop], names),
        )
        assert text == "Property 1 / Property 1"

    def test_street_part_alone_is_replaced_by_the_name(self) -> None:
        prop = _prop(name="Test Duplex", address="Unit 2, 100 Test St, Testville, TX 78701")
        names = mapper.advisor_property_names([prop])
        text = mapper.scrub_text(
            "leak at 100 Test St", mapper.property_text_replacements([prop], names),
        )
        assert text == "leak at Test Duplex"

    def test_reply_aliases_are_restored(self) -> None:
        reply = TaxAdvisorResponse(disclaimer="d", suggestions=[TaxSuggestion(
            id="r", category="c", severity="low", title="Check Property 1",
            description="Property 1 and Property 10", action="Review Property 1",
            confidence="high", affected_properties=["Property 1"],
        )])
        out = mapper.restore_property_names(reply, {"Property 1": "6738 Test Peerless"})
        s = out.suggestions[0]
        assert s.affected_properties == ["6738 Test Peerless"]
        assert s.title == "Check 6738 Test Peerless"
        assert s.description == "6738 Test Peerless and Property 10"
        assert s.action == "Review 6738 Test Peerless"

    def test_reply_without_aliases_is_untouched(self) -> None:
        reply = TaxAdvisorResponse(disclaimer="d", suggestions=[])
        assert mapper.restore_property_names(reply, {}) is reply


class TestPropertyData:
    def test_street_is_dropped_and_location_kept(self) -> None:
        data = mapper.to_property_data(_prop(), "Test Property 1")
        assert data["location"] == "Testville, TX 78701"
        assert "100 Test St" not in str(data)
        assert "address" not in data

    def test_unit_line_does_not_leak_the_street(self) -> None:
        prop = _prop(address="Unit 2, 100 Test St, Testville, TX 78701")
        assert mapper.to_property_data(prop, "p")["location"] == "Testville, TX 78701"

    def test_unparseable_address_gives_no_location(self) -> None:
        assert mapper.to_property_data(_prop(address="100 Test St"), "p")["location"] is None

    def test_non_pii_fields_survive(self) -> None:
        data = mapper.to_property_data(_prop(), "Test Property 1")
        assert data["name"] == "Test Property 1"
        assert data["type"] == "short_term"
        assert data["purchase_price"] == 250000.0
        assert data["personal_use_days"] == 7


class TestScheduleEEntry:
    def test_label_is_the_advisor_name_not_the_stored_label(self) -> None:
        prop = _prop(name="100 Test St")
        names = mapper.advisor_property_names([prop])
        inst = _instance(
            [_field("line_3", value_numeric=Decimal("900"))], form_name="schedule_e",
            property_id=prop.id, instance_label="100 Test St, Testville, TX 78701",
        )
        entry = mapper.to_schedule_e_entry(inst, names)
        assert entry["property_label"] == "Property 1"
        assert entry["fields"] == {"line_3": 900.0}
        assert "100 Test St" not in str(entry)

    def test_instance_without_a_property_has_no_label(self) -> None:
        inst = _instance([], form_name="schedule_e", instance_label="100 Test St")
        assert mapper.to_schedule_e_entry(inst, {})["property_label"] is None


class TestUnassignedExpense:
    def test_identifiers_and_addresses_in_text_are_redacted(self) -> None:
        txn = Transaction(
            id=uuid.uuid4(), transaction_date=date(2025, 6, 1), amount=Decimal("90.00"),
            vendor="Test Plumber 000-00-1234", description="acct 000000000 at 100 Test St",
            category="repairs", is_capital_improvement=False,
        )
        data = mapper.to_unassigned_expense(txn, (("100 Test St", "Property 1"),))
        assert data["vendor"] == "Test Plumber [redacted]"
        assert data["description"] == "acct [redacted] at Property 1"
        assert data["amount"] == 90.0
        assert data["category"] == "repairs"


class TestTaxFormEntry:
    def test_pii_fields_are_dropped(self) -> None:
        inst = _instance([
            _field("recipient_tin", value_text="000-00-1234"),
            _field("employee_ssn", value_text="000-00-5678"),
            _field("issuer_ein", value_text="00-0000000"),
            _field("account_number", value_text="000000000123"),
            _field("box_1", value_numeric=Decimal("1200.50")),
        ])
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {"box_1": 1200.5}

    def test_pii_ids_stay_out_even_if_a_form_defined_them(self, monkeypatch) -> None:
        monkeypatch.setitem(
            mapper.TAX_FORM_FIELD_DEFINITIONS, "1099_nec", [("box_1", "x"), ("recipient_tin", "y")],
        )
        inst = _instance([_field("recipient_tin", value_text="x"), _field("box_1", value_numeric=1)])
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {"box_1": 1.0}

    def test_unknown_field_ids_are_not_sent(self) -> None:
        inst = _instance([
            _field("recipient_name", value_text="Test Person"),
            _field("control_number", value_numeric=Decimal("1234567")),
            _field("box_1", value_numeric=Decimal("5")),
        ])
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {"box_1": 5.0}

    def test_form_without_a_definition_sends_no_fields(self) -> None:
        inst = _instance([_field("box_1", value_numeric=Decimal("5"))], form_name="mystery")
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {}

    def test_1098_property_address_box_is_excluded(self) -> None:
        inst = _instance([
            _field("box_8", value_text="100 Test St, Testville, TX 78701"),
            _field("box_1", value_numeric=Decimal("800")),
        ], form_name="1098")
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {"box_1": 800.0}

    def test_1095a_number_shaped_identifiers_are_excluded(self) -> None:
        inst = _instance([
            _field("box_1", value_numeric=Decimal("12345")),
            _field("box_2", value_numeric=Decimal("6789012")),
            _field("box_3", value_text="Test Insurer"),
        ], form_name="1095_a")
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {"box_3": "Test Insurer"}

    def test_state_id_boxes_are_excluded(self) -> None:
        for form, box in (("1099_k", "box_7"), ("1099_nec", "box_6"),
                          ("1099_misc", "box_17"), ("1099_r", "box_15")):
            inst = _instance([_field(box, value_numeric=Decimal("123456"))], form_name=form)
            assert mapper.to_tax_form_entry(inst, ())["fields"] == {}, form

    def test_issuer_ein_column_is_not_sent(self) -> None:
        inst = _instance([], issuer_ein="00-0000000", issuer_name="Test Payer LLC")
        entry = mapper.to_tax_form_entry(inst, ())
        assert "issuer_ein" not in entry
        assert entry["issuer_name"] == "Test Payer LLC"

    def test_text_in_allowed_fields_is_redacted(self) -> None:
        inst = _instance([_field("box_14", value_text="note 000-00-1234")], form_name="w2")
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {"box_14": "note [redacted]"}

    def test_names_and_labels_are_redacted_and_addresses_replaced(self) -> None:
        inst = _instance(
            [], issuer_name="Test Payer 000-00-1234", instance_label="Unit 100 Test St",
        )
        entry = mapper.to_tax_form_entry(inst, (("100 Test St", "Property 1"),))
        assert entry["issuer_name"] == "Test Payer [redacted]"
        assert entry["instance_label"] == "Unit Property 1"

    def test_numeric_text_and_boolean_values_survive(self) -> None:
        inst = _instance([
            _field("box_1", value_numeric=Decimal("0")),
            _field("box_15_state", value_text="TX"),
            _field("box_13_retirement", value_boolean=False),
        ], form_name="w2")
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {
            "box_1": 0.0, "box_15_state": "TX", "box_13_retirement": False,
        }


class TestKnownIssue:
    def test_ein_and_address_in_a_message_are_removed(self) -> None:
        issue = mapper.to_known_issue(
            "warning", "w2", None,
            "Possible duplicate: EIN 00-0000000 on 100 Test St, Testville, TX 78701",
            (("100 Test St, Testville, TX 78701", "Property 1"),),
        )
        assert issue["message"] == "Possible duplicate: EIN [redacted] on Property 1"
        assert issue["form_name"] == "w2"
