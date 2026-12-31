"""The tax advisor's payload mapper: identifiers never reach Claude."""
import time
import uuid
from datetime import date
from decimal import Decimal

import pytest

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

    def test_pii_ids_stay_out_even_if_a_form_defined_them(self, monkeypatch: pytest.MonkeyPatch) -> None:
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
            [], issuer_name="Test Payer 000-00-1234", instance_label="Rent for 100 Test St.",
        )
        entry = mapper.to_tax_form_entry(inst, (("100 Test St", "Property 1"),))
        assert entry["issuer_name"] == "Test Payer [redacted]"
        assert entry["instance_label"] == "Rent for Property 1"

    def test_the_w2_state_box_is_not_sent(self) -> None:
        inst = _instance([
            _field("box_15_state", value_text="CA 123-4567-8"),
            _field("box_1", value_numeric=Decimal("10")),
        ], form_name="w2")
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {"box_1": 10.0}

    def test_numeric_text_and_boolean_values_survive(self) -> None:
        inst = _instance([
            _field("box_1", value_numeric=Decimal("0")),
            _field("box_20", value_text="Testville"),
            _field("box_13_retirement", value_boolean=False),
        ], form_name="w2")
        assert mapper.to_tax_form_entry(inst, ())["fields"] == {
            "box_1": 0.0, "box_20": "Testville", "box_13_retirement": False,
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


class TestAddressMatching:
    REPLACEMENTS = (("100 Main St", "Property 1"),)

    @pytest.mark.parametrize(("text", "expected"), [
        ("at 100 Main St", "at Property 1"),
        ("at 100  main street.", "at Property 1"),
        ("at 100 MAIN ST.", "at Property 1"),
        ("at 1100 Main St", "at 1100 Main St"),
        ("at 100 Main Streets", "at 100 Main Streets"),
        ("at 2100 Main St", "at 2100 Main St"),
        ("100 Main St, Austin", "Property 1, Austin"),
    ])
    def test_matches_whole_words_only_and_any_spelling(self, text: str, expected: str) -> None:
        assert mapper.scrub_text(text, self.REPLACEMENTS) == expected

    def test_a_trailing_dot_after_any_word_goes_with_the_address(self) -> None:
        text = mapper.scrub_text("at 100 Test Bldg. now", (("100 Test Bldg", "Property 1"),))
        assert text == "at Property 1 now"

    def test_a_shorter_number_inside_a_longer_one_is_left_alone(self) -> None:
        assert mapper.scrub_text("110 Main St", (("10 Main St", "Property 1"),)) == "110 Main St"
        assert mapper.scrub_text("10 Main Street", (("10 Main St", "Property 1"),)) == "Property 1"

    def test_a_street_name_with_a_longer_suffix_word_is_left_alone(self) -> None:
        assert mapper.scrub_text("10 Main Streeter", (("10 Main Street", "P"),)) == "10 Main Streeter"


class TestStreetNamedProperties:
    @pytest.mark.parametrize("name", ["Unit B, 100 Test St", "Duplex @ 100 Test St", "100 test street unit B"])
    def test_a_name_holding_the_street_is_aliased_and_replaced_everywhere(self, name: str) -> None:
        prop = _prop(name=name, address="100 Test St, Testville, TX 78701")
        names = mapper.advisor_property_names([prop])
        assert names[prop.id] == "Property 1"
        replacements = mapper.property_text_replacements([prop], names)
        assert mapper.to_property_data(prop, names[prop.id])["name"] == "Property 1"
        assert mapper.scrub_text(f"paid for {name}", replacements) == "paid for Property 1"
        assert "Test St" not in str(mapper.to_property_data(prop, names[prop.id]))

    def test_an_alias_that_starts_another_propertys_name_is_not_used(self) -> None:
        street = _prop(id=uuid.UUID(int=2), name="100 Test St")
        clash = _prop(id=uuid.UUID(int=1), name="Property 2 (Annex)")
        assert mapper.advisor_property_names([street])[street.id] == "Property 1"
        names = mapper.advisor_property_names([clash, street])
        assert names[street.id] == "Address-named property 2"
        reply = TaxAdvisorResponse(disclaimer="d", suggestions=[TaxSuggestion(
            id="r", category="c", severity="low", title="t", description="d", action="a",
            confidence="high", affected_properties=["Property 2 (Annex)", names[street.id]],
        )])
        restored = mapper.restore_property_names(reply, mapper.alias_to_name([clash, street], names))
        assert restored.suggestions[0].affected_properties == ["Property 2 (Annex)", "100 Test St"]

    def test_units_sharing_a_street_get_one_neutral_name(self) -> None:
        unit_a = _prop(id=uuid.UUID(int=1), name="Test Unit A", address="Unit A, 100 Test St, Testville, TX 78701")
        unit_b = _prop(id=uuid.UUID(int=2), name="Test Unit B", address="Unit B, 100 Test St, Testville, TX 78701")
        names = mapper.advisor_property_names([unit_a, unit_b])
        replacements = mapper.property_text_replacements([unit_a, unit_b], names)
        assert mapper.scrub_text("fix at 100 Test St", replacements) == "fix at a property address"
        assert mapper.scrub_text("Unit B, 100 Test St, Testville, TX 78701", replacements) == "Test Unit B"

    def test_a_city_only_address_does_not_rewrite_city_words(self) -> None:
        prop = _prop(name="Austin", address="Austin, TX 78701")
        names = mapper.advisor_property_names([prop])
        assert names[prop.id] == "Austin"
        replacements = mapper.property_text_replacements([prop], names)
        assert mapper.scrub_text("Austin Energy bill", replacements) == "Austin Energy bill"

    def test_a_streetless_first_segment_is_the_street(self) -> None:
        prop = _prop(name="Test Plaza", address="Test Plaza, Testville, TX 78701")
        assert mapper.advisor_property_names([prop])[prop.id] == "Property 1"


_SSN_AND_PHONE = "SSN 123 - 45 - 6789, call (512) 555-0134"


class TestReplacementIsOnePass:
    def test_text_written_by_one_replacement_is_not_replaced_again(self) -> None:
        replacements = (("12 Elm St", "Property 5"), ("Property 5", "Lake House"))
        assert mapper.scrub_text("12 Elm St and Property 5", replacements) == "Property 5 and Lake House"

    def test_a_text_with_no_letter_replaces_nothing(self) -> None:
        for old in (".", "  ", "45", "..."):
            assert mapper.scrub_text(f"pay $5.00 {_SSN_AND_PHONE}", ((old, "Property 1"),)) == (
                "pay $5.00 SSN [redacted], call [redacted]"
            )

    def test_the_longest_text_wins_at_one_place(self) -> None:
        replacements = (("100 Test St, Testville", "Property 1"), ("100 Test St", "Property 2"))
        assert mapper.scrub_text("at 100 Test St, Testville", replacements) == "at Property 1"


class TestAliasAndSharedStreetDetails:
    def test_an_alias_inside_another_name_is_a_collision(self) -> None:
        street = _prop(id=uuid.UUID(int=2), name="100 Test St")
        lake = _prop(id=uuid.UUID(int=1), name="Lake Property 2")
        assert mapper.advisor_property_names([lake, street])[street.id] == "Address-named property 2"

    def test_suffix_spellings_still_count_as_one_shared_street(self) -> None:
        one = _prop(id=uuid.UUID(int=1), name="Test One", address="12 Elm St, Testville, TX 78701")
        two = _prop(id=uuid.UUID(int=2), name="Test Two", address="12 Elm Street, Testville, TX 78701")
        names = mapper.advisor_property_names([one, two])
        replacements = mapper.property_text_replacements([one, two], names)
        assert mapper.scrub_text("fix at 12 Elm St", replacements) == "fix at a property address"

    def test_a_street_named_name_does_not_undo_a_shared_street(self) -> None:
        one = _prop(id=uuid.UUID(int=1), name="12 Elm St", address="12 Elm St, Testville, TX 78701")
        two = _prop(id=uuid.UUID(int=2), name="Test Two", address="Unit 5, 12 Elm St, Testville, TX 78701")
        names = mapper.advisor_property_names([two, one])
        replacements = mapper.property_text_replacements([two, one], names)
        assert mapper.scrub_text("fix at 12 Elm St", replacements) == "fix at a property address"

    def test_a_unit_in_the_street_segment_does_not_hide_the_bare_street(self) -> None:
        prop = _prop(name="Test Duplex", address="12 Elm St Apt 4, Testville, TX 78701")
        names = mapper.advisor_property_names([prop])
        replacements = mapper.property_text_replacements([prop], names)
        assert mapper.scrub_text("repair at 12 Elm St", replacements) == "repair at Test Duplex"


# (address, the street as it may appear in text)
_SHAPES = [
    ("12 Elm St, TX 78701", "12 Elm St"),
    ("12 Elm St, Texas", "12 Elm St"),
    ("Apt 4, 12 Elm St, TX 78701", "12 Elm St"),
    ("Unit 2, 12 Elm St", "12 Elm St"),
    ("12 Elm St Apt 4, Testville, TX 78701", "12 Elm St"),
    ("12 Elm St Apt 4 Testville TX 78701", "12 Elm St"),
    ("45, Main St, Testville, TX", "45 Main St"),
    ("100 Test St, Testville, TX 78701, USA", "100 Test St"),
    (".", "12 Elm St"),
    ("  ", "12 Elm St"),
    ("..., Testville, TX", "12 Elm St"),
]


class TestEveryAddressShapeEndToEnd:
    @pytest.mark.parametrize(("address", "street"), _SHAPES)
    def test_no_street_ssn_or_phone_leaves_through_any_section(self, address: str, street: str) -> None:
        prop = _prop(id=uuid.UUID(int=1), name="Test Duplex", address=address)
        names = mapper.advisor_property_names([prop])
        assert names[prop.id] == "Test Duplex"  # no address shape makes a plain name look like a street
        replacements = mapper.property_text_replacements([prop], names)
        text = f"repair at {street} {_SSN_AND_PHONE}"
        txn = Transaction(
            id=uuid.UUID(int=2), transaction_date=date(2025, 6, 1), amount=Decimal("5.00"),
            vendor=text, description=text, category="repairs",
        )
        form = _instance([_field("box_14", value_text=text)], form_name="w2",
                         issuer_name=text, instance_label=text)
        sections = [
            mapper.to_property_data(prop, names[prop.id]),
            mapper.to_unassigned_expense(txn, replacements),
            mapper.to_tax_form_entry(form, replacements),
            mapper.to_known_issue("warning", "w2", None, text, replacements),
        ]
        sent = str(sections)
        for leaked in ("123", "6789", "555-0134", "(512)", street):
            if leaked == street and address.strip(" .") == "":
                continue  # no address was stored, so there is nothing to recognise
            if leaked == street and address.startswith("..."):
                continue
            assert leaked not in sent, (address, leaked, sent)


_ALL_IDS = "SSN 123-45-6789, call (512) 555-0199, EIN 12-3456789, mail a.b@x.com"

# (stored address, how a text may mention its street) the reviewers found leaking
_REVIEWED_SHAPES = [
    ("12A Elm St, TX 78701", "12A Elm St"),
    ("Apt 4, 12A Elm St, Austin, TX", "12A Elm St"),
    ("12-14 Elm St, TX 78701", "12-14 Elm St"),
    ("Unit 2, 12-14 Elm St, Austin, TX", "12-14 Elm St"),
    ("N123W456 Elm Rd, WI 53005", "N123W456 Elm Rd"),
    ("Apt 3, N123W456 Elm Rd, Brookfield, WI", "N123W456 Elm Rd"),
    ("PO Box 12, TX 78701", "PO Box 12"),
    ("Hwy 12 N, TX 78654", "Hwy 12 N"),
    ("#12 Elm St, Austin, TX", "#12 Elm St"),
    ("#12 Elm St, Austin, TX", "12 Elm St"),
    ("Building C, 12\u00bd Elm St, Austin, TX", "12\u00bd Elm St"),
    ("12 Elm St Austin, TX 78701", "12 Elm St"),
    ("Apt 4 12 Elm St, Austin, TX", "12 Elm St"),
    ("12 Elm St; Austin; TX 78701", "12 Elm St"),
    ("12 Elm St\nAustin, TX 78701", "12 Elm Street"),
    ("Unit 4, 12 Elm St, 2nd Floor, Austin, TX", "12 Elm St"),
    # "Unit 2, Elm St, TX" (a street name with no number) still shows "Elm St, TX" as its
    # location: a known, documented residual.
]


class TestReviewedShapesEndToEnd:
    @pytest.mark.parametrize(("address", "street"), _REVIEWED_SHAPES)
    def test_street_and_every_identifier_stay_out_of_every_section(self, address: str, street: str) -> None:
        prop = _prop(id=uuid.UUID(int=1), name="Test Duplex", address=address)
        names = mapper.advisor_property_names([prop])
        assert names[prop.id] == "Test Duplex"
        replacements = mapper.property_text_replacements([prop], names)
        text = f"repair at {street} {_ALL_IDS}"
        txn = Transaction(
            id=uuid.UUID(int=2), transaction_date=date(2025, 6, 1), amount=Decimal("5.00"),
            vendor=text, description=text, category="repairs",
        )
        form = _instance([_field("box_14", value_text=text)], form_name="w2",
                         issuer_name=text, instance_label=text)
        sent = str([
            mapper.to_property_data(prop, names[prop.id]),
            mapper.to_unassigned_expense(txn, replacements),
            mapper.to_tax_form_entry(form, replacements),
            mapper.to_known_issue("warning", "w2", None, text, replacements),
        ])
        for leaked in (street, "6789", "0199", "3456789", "a.b@", "x.com", "(512)"):
            assert leaked not in sent, (address, leaked)


class TestOneWordAddresses:
    @pytest.mark.parametrize("address", ["St", "N", "Way", "Unit", "TBD", "N/A", "Ave"])
    def test_a_one_word_address_replaces_nothing(self, address: str) -> None:
        prop = _prop(name="Test Duplex", address=address)
        names = mapper.advisor_property_names([prop])
        replacements = mapper.property_text_replacements([prop], names)
        text = "North wing on St. Patrick Street; Way to go; Basis TBD; N/A; Unit cost"
        assert mapper.scrub_text(text, replacements) == text


class TestReplacementSpeed:
    def test_many_properties_over_a_long_text_stay_fast(self) -> None:
        props = [
            _prop(id=uuid.UUID(int=i + 1), name=f"Test House {i}",
                  address=f"Unit {i}, {i * 7 + 1} Test{i} Rd Suite {i}, Testville{i}, TX 7{i:04d}")
            for i in range(200)
        ]
        names = mapper.advisor_property_names(props)
        replacements = mapper.property_text_replacements(props, names)
        text = "Plumber fixed the sink at unit, invoice 4411 paid, then 999 Other Rd gutters. " * 270
        started = time.perf_counter()
        out = mapper.scrub_text(text, replacements)
        assert time.perf_counter() - started < 1.0
        assert out is not None and "999 Other Rd" in out  # not any property's address
