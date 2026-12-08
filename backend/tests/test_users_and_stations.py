from app.core.permissions import Role


def test_admin_creates_station_and_station_user(client, make_org, make_user, auth_headers):
    admin = make_user(make_org())
    headers = auth_headers(admin)

    station = client.post(
        "/api/v1/stations",
        headers=headers,
        json={"code": "p010", "name": "Posto Rodovia", "city": "Curitiba", "state": "PR"},
    )
    assert station.status_code == 201, station.text
    assert station.json()["code"] == "P010"

    user = client.post(
        "/api/v1/users",
        headers=headers,
        json={
            "email": "Frentista@Rede-Exemplo.example.com",
            "full_name": "João Frentista",
            "password": "senha-forte-1",
            "role": "frentista",
            "station_id": station.json()["id"],
        },
    )
    assert user.status_code == 201, user.text
    assert user.json()["email"] == "frentista@rede-exemplo.example.com"

    listed = client.get("/api/v1/users", headers=headers).json()
    assert {u["email"] for u in listed} == {admin.email, "frentista@rede-exemplo.example.com"}


def test_duplicate_station_code_conflicts(client, make_org, make_user, make_station, auth_headers):
    org = make_org()
    make_station(org, code="P001")
    resp = client.post(
        "/api/v1/stations",
        headers=auth_headers(make_user(org)),
        json={"code": "p001", "name": "Outro"},
    )
    assert resp.status_code == 409


def test_station_role_requires_station(client, make_org, make_user, auth_headers):
    resp = client.post(
        "/api/v1/users",
        headers=auth_headers(make_user(make_org())),
        json={
            "email": "x@rede-exemplo.example.com",
            "full_name": "Sem Posto",
            "password": "senha-forte-1",
            "role": "frentista",
        },
    )
    assert resp.status_code == 422
    assert "posto" in resp.json()["detail"]


def test_commercial_role_cannot_have_station(
    client, make_org, make_user, make_station, auth_headers
):
    org = make_org()
    station = make_station(org)
    resp = client.post(
        "/api/v1/users",
        headers=auth_headers(make_user(org)),
        json={
            "email": "vendedor@rede-exemplo.example.com",
            "full_name": "Vendedor",
            "password": "senha-forte-1",
            "role": "vendedor",
            "station_id": str(station.id),
        },
    )
    assert resp.status_code == 422


def test_duplicate_email_conflicts(client, make_org, make_user, auth_headers):
    admin = make_user(make_org())
    resp = client.post(
        "/api/v1/users",
        headers=auth_headers(admin),
        json={
            "email": admin.email,
            "full_name": "Repetido",
            "password": "senha-forte-1",
            "role": "vendedor",
        },
    )
    assert resp.status_code == 409


def test_non_admin_cannot_manage(client, make_org, make_user, make_station, auth_headers):
    org = make_org()
    station = make_station(org)
    frentista = make_user(
        org, email="f@rede-exemplo.example.com", role=Role.FRENTISTA, station=station
    )
    headers = auth_headers(frentista)

    assert client.get("/api/v1/users", headers=headers).status_code == 403
    resp = client.post("/api/v1/stations", headers=headers, json={"code": "X", "name": "X"})
    assert resp.status_code == 403
    # Mas pode listar os postos da própria organização.
    assert client.get("/api/v1/stations", headers=headers).status_code == 200


def test_tenant_isolation(client, make_org, make_user, make_station, auth_headers):
    org_a = make_org(slug="rede-a", name="Rede A")
    org_b = make_org(slug="rede-b", name="Rede B")
    make_station(org_a, code="A1")
    station_b = make_station(org_b, code="B1")
    admin_a = make_user(org_a, email="admin@a.example.com")
    make_user(org_b, email="admin@b.example.com")
    headers = auth_headers(admin_a)

    stations = client.get("/api/v1/stations", headers=headers).json()
    assert [s["code"] for s in stations] == ["A1"]

    users = client.get("/api/v1/users", headers=headers).json()
    assert [u["email"] for u in users] == ["admin@a.example.com"]

    # Não pode vincular usuário a posto de outra organização.
    resp = client.post(
        "/api/v1/users",
        headers=headers,
        json={
            "email": "intruso@a.example.com",
            "full_name": "Intruso",
            "password": "senha-forte-1",
            "role": "frentista",
            "station_id": str(station_b.id),
        },
    )
    assert resp.status_code == 422
