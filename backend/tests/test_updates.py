from app.core.permissions import Role


def test_update_station(client, make_org, make_user, make_station, auth_headers):
    org = make_org()
    station = make_station(org)
    headers = auth_headers(make_user(org))

    resp = client.patch(
        f"/api/v1/stations/{station.id}",
        headers=headers,
        json={"name": "Posto Novo Nome", "is_active": False, "code": "ZZZ"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["name"] == "Posto Novo Nome"
    assert body["is_active"] is False
    assert body["code"] == station.code  # código não é editável


def test_cannot_link_user_to_inactive_station(
    client, make_org, make_user, make_station, auth_headers
):
    org = make_org()
    station = make_station(org)
    headers = auth_headers(make_user(org))
    client.patch(f"/api/v1/stations/{station.id}", headers=headers, json={"is_active": False})

    resp = client.post(
        "/api/v1/users",
        headers=headers,
        json={
            "email": "novo@rede-exemplo.example.com",
            "full_name": "Novo",
            "password": "senha-forte-1",
            "role": "frentista",
            "station_id": str(station.id),
        },
    )
    assert resp.status_code == 422
    assert "inativo" in resp.json()["detail"]


def test_deactivated_user_loses_access(client, make_org, make_user, make_station, auth_headers):
    org = make_org()
    admin_headers = auth_headers(make_user(org))
    frentista = make_user(
        org, email="f@rede-exemplo.example.com", role=Role.FRENTISTA, station=make_station(org)
    )
    frentista_headers = auth_headers(frentista)

    resp = client.patch(
        f"/api/v1/users/{frentista.id}", headers=admin_headers, json={"is_active": False}
    )
    assert resp.status_code == 200
    # Token emitido antes continua inválido, porque /me checa is_active a cada requisição.
    assert client.get("/api/v1/auth/me", headers=frentista_headers).status_code == 401


def test_promote_station_user_to_seller_unlinks_station(
    client, make_org, make_user, make_station, auth_headers
):
    org = make_org()
    headers = auth_headers(make_user(org))
    user = make_user(
        org, email="f@rede-exemplo.example.com", role=Role.FRENTISTA, station=make_station(org)
    )

    resp = client.patch(f"/api/v1/users/{user.id}", headers=headers, json={"role": "vendedor"})
    assert resp.status_code == 200, resp.text
    assert resp.json()["role"] == "vendedor"
    assert resp.json()["station_id"] is None


def test_change_to_station_role_requires_station(client, make_org, make_user, auth_headers):
    org = make_org()
    headers = auth_headers(make_user(org))
    seller = make_user(org, email="v@rede-exemplo.example.com", role=Role.VENDEDOR)
    resp = client.patch(f"/api/v1/users/{seller.id}", headers=headers, json={"role": "frentista"})
    assert resp.status_code == 422


def test_admin_cannot_lock_themselves_out(client, make_org, make_user, auth_headers):
    admin = make_user(make_org())
    headers = auth_headers(admin)
    assert (
        client.patch(
            f"/api/v1/users/{admin.id}", headers=headers, json={"is_active": False}
        ).status_code
        == 422
    )
    assert (
        client.patch(
            f"/api/v1/users/{admin.id}", headers=headers, json={"role": "vendedor"}
        ).status_code
        == 422
    )
    # Mas pode mudar o próprio nome.
    resp = client.patch(f"/api/v1/users/{admin.id}", headers=headers, json={"full_name": "Novo"})
    assert resp.status_code == 200


def test_reset_password(client, make_org, make_user, auth_headers):
    org = make_org()
    headers = auth_headers(make_user(org))
    seller = make_user(org, email="v@rede-exemplo.example.com", role=Role.VENDEDOR)
    client.patch(f"/api/v1/users/{seller.id}", headers=headers, json={"password": "nova-senha-123"})
    resp = client.post(
        "/api/v1/auth/login", json={"email": seller.email, "password": "nova-senha-123"}
    )
    assert resp.status_code == 200


def test_update_user_from_other_org_is_404(client, make_org, make_user, auth_headers):
    org_a = make_org(slug="a", name="A")
    org_b = make_org(slug="b", name="B")
    headers = auth_headers(make_user(org_a, email="admin@a.example.com"))
    other = make_user(org_b, email="admin@b.example.com")
    resp = client.patch(f"/api/v1/users/{other.id}", headers=headers, json={"full_name": "Xavier"})
    assert resp.status_code == 404
