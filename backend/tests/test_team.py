import pytest

from app.core.permissions import Role


@pytest.fixture
def team(make_org, make_user, make_station, auth_headers):
    org = make_org()
    p1 = make_station(org, code="P001", name="Posto Centro")
    p2 = make_station(org, code="P002", name="Posto Norte")
    u = {
        "admin": make_user(org, email="admin@cf.example.com"),
        "ger1": make_user(org, email="ger1@cf.example.com", role=Role.GERENTE_POSTO, station=p1),
        "ger2": make_user(org, email="ger2@cf.example.com", role=Role.GERENTE_POSTO, station=p2),
        "fr1": make_user(org, email="fr1@cf.example.com", role=Role.FRENTISTA, station=p1),
        "fr2": make_user(org, email="fr2@cf.example.com", role=Role.FRENTISTA, station=p2),
        "vend": make_user(org, email="vend@cf.example.com", role=Role.VENDEDOR),
    }
    h = {k: auth_headers(v) for k, v in u.items()}
    return {"p1": p1, "p2": p2, "u": u, "h": h}


def new_user(**extra):
    return {"full_name": "Pessoa Nova", "password": "senha-forte-1", **extra}


def test_admin_creates_station_manager(client, team):
    r = client.post(
        "/api/v1/users",
        headers=team["h"]["admin"],
        json=new_user(
            email="ger3@cf.example.com", role="gerente_posto", station_id=str(team["p2"].id)
        ),
    )
    assert r.status_code == 201


def test_manager_sees_only_own_station(client, team):
    users = client.get("/api/v1/users", headers=team["h"]["ger1"]).json()
    assert {x["email"] for x in users} == {"ger1@cf.example.com", "fr1@cf.example.com"}
    other = team["u"]["fr2"]
    assert client.get(f"/api/v1/users/{other.id}", headers=team["h"]["ger1"]).status_code == 404


def test_manager_creates_team_in_own_station(client, team):
    h = team["h"]["ger1"]
    for role in ("chefe_escritorio", "chefe_pista", "frentista"):
        r = client.post(
            "/api/v1/users",
            headers=h,
            # Mesmo pedindo outro posto, vai para o do gerente.
            json=new_user(email=f"{role}@cf.example.com", role=role, station_id=str(team["p2"].id)),
        )
        assert r.status_code == 201, r.text
        assert r.json()["station_id"] == str(team["p1"].id)


@pytest.mark.parametrize("role", ["gerente_posto", "vendedor", "gerente_comercial", "admin"])
def test_manager_cannot_create_other_roles(client, team, role):
    r = client.post(
        "/api/v1/users",
        headers=team["h"]["ger1"],
        json=new_user(email="x@cf.example.com", role=role),
    )
    assert r.status_code == 422


def test_manager_updates_team(client, team):
    h, fr1 = team["h"]["ger1"], team["u"]["fr1"]
    r = client.patch(f"/api/v1/users/{fr1.id}", headers=h, json={"role": "chefe_pista"})
    assert r.status_code == 200 and r.json()["role"] == "chefe_pista"
    r = client.patch(f"/api/v1/users/{fr1.id}", headers=h, json={"is_active": False})
    assert r.json()["is_active"] is False
    # Não promove a gerente nem troca de posto.
    assert (
        client.patch(
            f"/api/v1/users/{fr1.id}", headers=h, json={"role": "gerente_posto"}
        ).status_code
        == 422
    )
    r = client.patch(f"/api/v1/users/{fr1.id}", headers=h, json={"station_id": str(team["p2"].id)})
    assert r.json()["station_id"] == str(team["p1"].id)


def test_manager_cannot_touch_other_station_or_managers(client, team):
    h = team["h"]["ger1"]
    assert (
        client.patch(
            f"/api/v1/users/{team['u']['fr2'].id}", headers=h, json={"full_name": "Xavier"}
        ).status_code
        == 404
    )
    # Outro gerente do mesmo posto também não pode ser alterado por ele.
    assert (
        client.patch(
            f"/api/v1/users/{team['u']['ger2'].id}", headers=h, json={"full_name": "Xavier"}
        ).status_code
        == 404
    )


def test_manager_edits_own_name_but_not_role(client, team):
    h, me = team["h"]["ger1"], team["u"]["ger1"]
    assert (
        client.patch(
            f"/api/v1/users/{me.id}", headers=h, json={"full_name": "Gerente Um"}
        ).status_code
        == 200
    )
    assert (
        client.patch(f"/api/v1/users/{me.id}", headers=h, json={"role": "frentista"}).status_code
        == 422
    )


def test_other_roles_cannot_manage_users(client, team):
    for who in ("fr1", "vend"):
        assert client.get("/api/v1/users", headers=team["h"][who]).status_code == 403


def test_station_manager_has_no_commercial_access(client, team):
    h = team["h"]["ger1"]
    assert client.get("/api/v1/companies", headers=h).status_code == 403
    assert client.get("/api/v1/board", headers=h).status_code == 403
