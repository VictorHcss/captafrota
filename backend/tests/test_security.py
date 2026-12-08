import uuid

import pytest

from app.core.security import (
    InvalidTokenError,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


def test_password_hash_roundtrip():
    h = hash_password("minha-senha")
    assert h != "minha-senha"
    assert verify_password("minha-senha", h)
    assert not verify_password("outra-senha", h)


def test_verify_password_with_garbage_hash():
    assert not verify_password("x", "not-a-hash")


def test_token_roundtrip():
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    assert decode_access_token(create_access_token(user_id, org_id)) == (user_id, org_id)


def test_tampered_token_rejected():
    token = create_access_token(uuid.uuid4(), uuid.uuid4())
    with pytest.raises(InvalidTokenError):
        decode_access_token(token[:-2] + "xx")
