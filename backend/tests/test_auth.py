from app.core.permissions import Role


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_login_and_me(client, make_org, make_user, auth_headers):
    org = make_org()
    user = make_user(org)

    resp = client.get("/api/v1/auth/me", headers=auth_headers(user))

    assert resp.status_code == 200
    body = resp.json()
    assert body["email"] == user.email
    assert body["organization_id"] == str(org.id)
    assert "password_hash" not in body


def test_login_is_case_insensitive_on_email(client, make_org, make_user):
    user = make_user(make_org())
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": user.email.upper(), "password": "senha-segura-123"},
    )
    assert resp.status_code == 200


def test_login_wrong_password(client, make_org, make_user):
    user = make_user(make_org())
    resp = client.post("/api/v1/auth/login", json={"email": user.email, "password": "errada"})
    assert resp.status_code == 401


def test_login_unknown_email_same_error(client):
    resp = client.post(
        "/api/v1/auth/login", json={"email": "ninguem@x.example.com", "password": "qualquer"}
    )
    assert resp.status_code == 401
    assert resp.json()["detail"] == "E-mail ou senha inválidos."


def test_inactive_user_cannot_login(client, make_org, make_user):
    user = make_user(make_org(), is_active=False)
    resp = client.post(
        "/api/v1/auth/login", json={"email": user.email, "password": "senha-segura-123"}
    )
    assert resp.status_code == 401


def test_me_requires_token(client):
    assert client.get("/api/v1/auth/me").status_code == 401


def test_me_rejects_invalid_token(client):
    resp = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer abc"})
    assert resp.status_code == 401


def test_change_own_password(client, make_org, make_user, auth_headers):
    user = make_user(make_org(), role=Role.ADMIN)
    h = auth_headers(user)
    url = "/api/v1/auth/change-password"

    wrong = client.post(
        url, headers=h, json={"current_password": "x", "new_password": "nova-senha-1"}
    )
    assert wrong.status_code == 422 and "atual" in wrong.json()["detail"]
    same = client.post(
        url,
        headers=h,
        json={"current_password": "senha-segura-123", "new_password": "senha-segura-123"},
    )
    assert same.status_code == 422
    short = client.post(
        url, headers=h, json={"current_password": "senha-segura-123", "new_password": "curta"}
    )
    assert short.status_code == 422

    ok = client.post(
        url,
        headers=h,
        json={"current_password": "senha-segura-123", "new_password": "nova-senha-123"},
    )
    assert ok.status_code == 204
    old = client.post(
        "/api/v1/auth/login", json={"email": user.email, "password": "senha-segura-123"}
    )
    assert old.status_code == 401
    new = client.post(
        "/api/v1/auth/login", json={"email": user.email, "password": "nova-senha-123"}
    )
    assert new.status_code == 200


def test_every_profile_can_change_own_password(
    client, make_org, make_user, make_station, auth_headers
):
    org = make_org()
    st = make_station(org)
    for role in Role:
        station = (
            st
            if role in {Role.GERENTE_POSTO, Role.CHEFE_ESCRITORIO, Role.CHEFE_PISTA, Role.FRENTISTA}
            else None
        )
        u = make_user(org, email=f"{role.value}@cf.example.com", role=role, station=station)
        r = client.post(
            "/api/v1/auth/change-password",
            headers=auth_headers(u),
            json={"current_password": "senha-segura-123", "new_password": "outra-senha-123"},
        )
        assert r.status_code == 204, role


def test_change_password_requires_login(client):
    r = client.post(
        "/api/v1/auth/change-password", json={"current_password": "a", "new_password": "bbbbbbbb"}
    )
    assert r.status_code == 401
