"""``withhold_urls_in_text`` hides every secret ``url_scrubber_for_one_call`` hides.

The withholding pass runs where per-URL work is unaffordable (text past ``URL_TEXT_MAX_LENGTH``, a
spent budget), with a looser pattern than the strict one: it skips the hostname check to be cheap.
Nothing else pins that the loose pattern still finds each URL the strict one reduces, so a narrower
loose pattern would leak a secret only on those paths. The differential below states the property
directly: for each form, a secret the strict pass removes is removed by the withholding pass too.
"""

from __future__ import annotations

import pytest

from platform_shared.core.url_text_scrubbing import url_scrubber_for_one_call, withhold_urls_in_text

_SECRET = "Zk3mQ9vTn2LpX7wRb4HsYa8D"
_OTHER = "Qw8rTy2uIo5pAs7dFg1hJk4L"

# (text, secrets in it): every form the strict pass reduces.
_STRICT_COVERS: dict[str, tuple[str, tuple[str, ...]]] = {
    "absolute": (f"see https://h.example/feed/{_SECRET}.ics now", (_SECRET,)),
    "scheme-relative //": (f"load //cdn.example.com/{_SECRET}.js now", (_SECRET,)),
    "scheme-relative ///": (f"load ///cdn.example.com/{_SECRET}.js now", (_SECRET,)),
    "scheme-relative ////": (f"load ////cdn.example.com/{_SECRET}.js now", (_SECRET,)),
    "uppercase scheme": (f"GET HTTPS://H.EXAMPLE/feed/{_SECRET}.ics", (_SECRET,)),
    "mixed-case webcal": (f"WebCal://h.example/{_SECRET}.ics", (_SECRET,)),
    "ftp": (f"fetch ftp://files.example/{_SECRET}/a.csv", (_SECRET,)),
    "webcals": (f"subscribe webcals://h.example/{_SECRET}.ics", (_SECRET,)),
    "ftps": (f"fetch ftps://files.example/{_SECRET}/a.csv", (_SECRET,)),
    "credentials": (f"https://user:{_SECRET}@h.example/p", (_SECRET,)),
    "scheme-relative credentials": (f"//user:{_SECRET}@h.example/p", (_SECRET,)),
    "credentials with a slash in the password": (f"https://user:pa/{_SECRET}@h.example/p", (_SECRET,)),
    "trailing period": (f"saw https://h.example/{_SECRET}.", (_SECRET,)),
    "trailing punctuation run": (f"saw https://h.example/{_SECRET}.,;:!?)", (_SECRET,)),
    "closing parenthesis": (f"(see https://h.example/feed/{_SECRET})", (_SECRET,)),
    "double-quoted": (f'url="https://h.example/feed/{_SECRET}"', (_SECRET,)),
    "single-quoted": (f"url='https://h.example/feed/{_SECRET}'", (_SECRET,)),
    "angle brackets": (f"<https://h.example/feed/{_SECRET}>", (_SECRET,)),
    "adjacent, space separated": (f"https://a.example/{_SECRET} https://b.example/{_OTHER}", (_SECRET, _OTHER)),
    "adjacent, comma separated": (f"https://a.example/{_SECRET},https://b.example/{_OTHER}", (_SECRET, _OTHER)),
    "adjacent, no separator": (f"https://a.example/{_SECRET}https://b.example/{_OTHER}", (_SECRET, _OTHER)),
    "mixed absolute and relative": (f"https://a.example/{_SECRET} //b.example/{_OTHER}", (_SECRET, _OTHER)),
    "port": (f"https://h.example:8443/feed/{_SECRET}", (_SECRET,)),
    "localhost with a port": (f"http://localhost:8000/{_SECRET}", (_SECRET,)),
    "query": (f"https://h.example/a?q={_SECRET}&x=1", (_SECRET,)),
    "query name": (f"https://h.example/a?{_SECRET}=1", (_SECRET,)),
    "fragment": (f"https://h.example/a#{_SECRET}", (_SECRET,)),
    "punycode host": (f"https://xn--bcher-kva.example/{_SECRET}", (_SECRET,)),
    "JSON string value": (f'{{"url": "https://h.example/feed/{_SECRET}.ics", "n": 1}}', (_SECRET,)),
    "JSON scheme-relative value": (f'{{"src": "//cdn.example.com/{_SECRET}.js"}}', (_SECRET,)),
    "JSON list": (f'["https://a.example/{_SECRET}", "https://b.example/{_OTHER}"]', (_SECRET, _OTHER)),
    "log line": (f"HTTP Request: GET https://h.example/icalendar/{_SECRET}.ics 'HTTP/1.1 404'", (_SECRET,)),
}

# Forms the strict pass does not read (it may leave the secret): the withholding pass must still never
# keep a secret the strict pass removed, and for these the loose pattern is allowed to do better.
_STRICT_MAY_SKIP: dict[str, tuple[str, tuple[str, ...]]] = {
    "IPv6 host": (f"https://[2001:db8::1]:8443/{_SECRET}", (_SECRET,)),
    "scheme-relative IPv6": (f"//[::1]/{_SECRET}", (_SECRET,)),
    "IDN host": (f"https://bücher.example/{_SECRET}", (_SECRET,)),
    "scheme-relative IDN": (f"//bücher.example/{_SECRET}", (_SECRET,)),
    "underscore host": (f"//my_host.internal/{_SECRET}", (_SECRET,)),
    "single-label host": (f"//intranet/{_SECRET}", (_SECRET,)),
}

_ALL_FORMS = {**_STRICT_COVERS, **_STRICT_MAY_SKIP}


@pytest.mark.parametrize(("text", "secrets"), list(_STRICT_COVERS.values()), ids=list(_STRICT_COVERS))
def test_the_strict_pass_hides_each_secret_of_a_covered_form(text: str, secrets: tuple[str, ...]) -> None:
    """The precondition of the differential: these forms are ones the strict pass really reduces."""
    strict = url_scrubber_for_one_call()(text)
    assert [secret for secret in secrets if secret in strict] == []


@pytest.mark.parametrize(("text", "secrets"), list(_ALL_FORMS.values()), ids=list(_ALL_FORMS))
def test_withholding_hides_every_secret_the_strict_pass_hides(text: str, secrets: tuple[str, ...]) -> None:
    strict = url_scrubber_for_one_call()(text)
    withheld = withhold_urls_in_text(text)
    leaked = [secret for secret in secrets if secret not in strict and secret in withheld]
    assert leaked == [], f"strict: {strict!r}; withheld: {withheld!r}"


def test_withholding_keeps_the_text_around_a_url() -> None:
    assert withhold_urls_in_text(f"poll https://h.example/{_SECRET}.ics failed") == "poll https://[Filtered] failed"
