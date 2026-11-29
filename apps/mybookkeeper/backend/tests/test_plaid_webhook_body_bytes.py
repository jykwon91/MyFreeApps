"""Plaid signs the exact bytes it sends, and the JSON surrogate middleware sits in front of that check.

A body without a lone surrogate must reach the verifier byte for byte, whatever the case of
its escapes (an escaped emoji is a high and a low escape; Plaid may write the hex either way).
A body that does carry one is rewritten first, so its signature no longer matches: a 401,
never a 500.
"""
from __future__ import annotations

import hashlib
import json
import time
from collections.abc import Iterator
from unittest.mock import AsyncMock, patch

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from jwt.algorithms import ECAlgorithm

from app.api import plaid as plaid_routes
from app.main import app
from app.schemas.plaid.wire.plaid_wire_verification_key import PlaidWireVerificationKey
from app.services.plaid import plaid_webhook_verifier as verifier

_VERIFY = "app.api.plaid.plaid_webhook_verifier.verify"
_HANDLE = "app.api.plaid.plaid_webhook_service.handle"
_FETCH = "app.services.plaid.plaid_webhook_verifier.plaid_client.get_webhook_verification_key"
_KID = "kid-1"
_BS = chr(92)
_JSON = {"Content-Type": "application/json"}


def _plaid_body(*escapes: str) -> bytes:
    text = " ".join(escapes)
    return (
        '{"webhook_type":"TRANSACTIONS","webhook_code":"SYNC_UPDATES_AVAILABLE","item_id":"item-1",'
        f'"error":{{"display_message":"caf{_BS}u00e9 {text} a{_BS}/b"}}}}'
    ).encode()


_PAIRS = [f"{_BS}ud83d{_BS}ude00", f"{_BS}uD83D{_BS}uDE00", f"{_BS}ud83D{_BS}uDe00"]
_CLEAN_BODY = _plaid_body(*_PAIRS)
_LONE_BODY = _plaid_body(f"{_BS}ud800", *_PAIRS)


def _signed(private_key: ec.EllipticCurvePrivateKey, body: bytes) -> str:
    claims = {"iat": int(time.time()), "request_body_sha256": hashlib.sha256(body).hexdigest()}
    return jwt.encode(claims, private_key, algorithm="ES256", headers={"kid": _KID})


@pytest.fixture()
def client() -> Iterator[TestClient]:
    plaid_routes._webhook_limiter.reset()
    verifier.clear_key_cache()
    yield TestClient(app)
    verifier.clear_key_cache()


def test_a_body_with_escaped_pairs_reaches_the_verifier_byte_for_byte(client: TestClient) -> None:
    verify = AsyncMock()
    with patch(_VERIFY, verify), patch(_HANDLE, AsyncMock(return_value=None)):
        response = client.post("/plaid/webhook", content=_CLEAN_BODY, headers={**_JSON, "Plaid-Verification": "jwt"})

    assert response.status_code == 200
    verify.assert_awaited_once_with(_CLEAN_BODY, "jwt")
    assert json.loads(_CLEAN_BODY)["error"]["display_message"].count(chr(0x1F600)) == len(_PAIRS)


def test_a_body_with_escaped_pairs_passes_the_real_signature_check(client: TestClient) -> None:
    key = ec.generate_private_key(ec.SECP256R1())
    jwk = PlaidWireVerificationKey(**json.loads(ECAlgorithm.to_jwk(key.public_key())), kid=_KID, alg="ES256", use="sig")
    with patch(_FETCH, AsyncMock(return_value=jwk)), patch(_HANDLE, AsyncMock(return_value=None)):
        response = client.post(
            "/plaid/webhook", content=_CLEAN_BODY, headers={**_JSON, "Plaid-Verification": _signed(key, _CLEAN_BODY)},
        )

    assert response.status_code == 200


def test_a_body_with_a_lone_surrogate_fails_the_signature_check_as_a_401(client: TestClient) -> None:
    key = ec.generate_private_key(ec.SECP256R1())
    jwk = PlaidWireVerificationKey(**json.loads(ECAlgorithm.to_jwk(key.public_key())), kid=_KID, alg="ES256", use="sig")
    handle = AsyncMock()
    with patch(_FETCH, AsyncMock(return_value=jwk)), patch(_HANDLE, handle):
        response = client.post(
            "/plaid/webhook", content=_LONE_BODY, headers={**_JSON, "Plaid-Verification": _signed(key, _LONE_BODY)},
        )

    assert response.status_code == 401
    handle.assert_not_awaited()
