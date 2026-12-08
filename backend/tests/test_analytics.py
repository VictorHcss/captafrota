import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import update

from app.core.permissions import Role
from app.models import Lead

CNPJ_A = "11.222.333/0001-81"
CNPJ_B = "12.ABC.345/01DE-35"
CNPJ_C = "45.099.712/0001-48"


@pytest.fixture
def org(make_org, make_user, make_station, auth_headers):
    o = make_org()
    p1 = make_station(o, code="P001", name="Posto Centro")
    p2 = make_station(o, code="P002", name="Posto Norte")
    make_station(o, code="P003", name="Posto Sem Captação")
    u = {
        "admin": make_user(o, email="admin@cf.example.com"),
        "gc": make_user(o, email="gc@cf.example.com", role=Role.GERENTE_COMERCIAL),
        "ana": make_user(o, email="ana@cf.example.com", role=Role.VENDEDOR),
        "ger1": make_user(o, email="ger1@cf.example.com", role=Role.GERENTE_POSTO, station=p1),
        "fr1": make_user(o, email="fr1@cf.example.com", role=Role.FRENTISTA, station=p1),
        "fr2": make_user(o, email="fr2@cf.example.com", role=Role.FRENTISTA, station=p2),
    }
    return {"p1": p1, "p2": p2, "u": u, "h": {k: auth_headers(v) for k, v in u.items()}}


def lead(client, h, cnpj):
    r = client.post(
        "/api/v1/leads",
        headers=h,
        json={"cnpj": cnpj, "legal_name": "Empresa X", "qualification": "qualificada"},
    )
    assert r.status_code == 201, r.text
    return r.json()


def stage_id(client, h, name):
    stages = client.get("/api/v1/pipelines", headers=h).json()[0]["stages"]
    return next(s["id"] for s in stages if s["name"] == name)


def card_id(client, h, lead_id):
    for col in client.get("/api/v1/board", headers=h).json()["columns"]:
        for c in col["cards"]:
            if c["lead"]["id"] == lead_id:
                return c["id"]
    raise AssertionError


def test_org_analytics(client, org, db):
    h = org["h"]
    a = lead(client, h["fr1"], CNPJ_A)  # nova
    lead(client, h["fr1"], CNPJ_A)  # existente
    c = lead(client, h["fr2"], CNPJ_B)  # nova
    lead(client, h["fr2"], CNPJ_C)  # nova, fica sem ação

    # Ana ganha a captação A e perde a C.
    client.post(
        f"/api/v1/deals/{card_id(client, h['ana'], a['id'])}/move",
        headers=h["ana"],
        json={"stage_id": stage_id(client, h["ana"], "Convertida")},
    )
    client.post(
        f"/api/v1/deals/{card_id(client, h['ana'], c['id'])}/move",
        headers=h["ana"],
        json={"stage_id": stage_id(client, h["ana"], "Empresa desistiu")},
    )

    # Uma captação antiga (fora do período) conta só na tendência.
    old = lead(client, h["fr2"], CNPJ_B)
    db.execute(
        update(Lead)
        .where(Lead.id == uuid.UUID(old["id"]))
        .values(created_at=datetime.now(UTC) - timedelta(days=40))
    )
    db.commit()

    r = client.get("/api/v1/analytics", headers=h["gc"], params={"days": 30})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["scope"] == "organizacao"
    assert d["leads"] == {
        "total": 4,
        "new_company": 3,
        "existing_company": 1,
        "previous_total": 1,
    }
    assert sum(p["total"] for p in d["series"]) == 4
    assert len(d["series"]) in (30, 31)

    stations = {s["code"]: s for s in d["by_station"]}
    assert (stations["P001"]["total"], stations["P001"]["won"]) == (2, 1)
    assert stations["P002"]["total"] == 2
    assert stations["P003"]["total"] == 0  # aparece mesmo sem captação

    f = d["funnel"]
    assert (f["open"], f["won"], f["lost"]) == (2, 1, 1)
    assert f["conversion_rate"] == 0.5
    assert {s["name"]: s["count"] for s in f["stages"]}["Novas captações"] == 2

    [seller] = d["sellers"]
    assert (seller["name"], seller["won"], seller["lost"], seller["conversion_rate"]) == (
        "Usuário Teste",
        1,
        1,
        0.5,
    )
    creators = {x["user_id"]: x for x in d["by_creator"]}
    assert creators[str(org["u"]["fr1"].id)]["total"] == 2

    t = d["timing"]
    assert t["avg_hours_to_first_action"] is not None
    assert t["avg_days_to_close"] is not None
    assert t["waiting_without_action"] == 2


def test_station_filter(client, org):
    h = org["h"]
    lead(client, h["fr1"], CNPJ_A)
    lead(client, h["fr2"], CNPJ_B)
    d = client.get(
        "/api/v1/analytics", headers=h["admin"], params={"station_id": str(org["p2"].id)}
    ).json()
    assert d["leads"]["total"] == 1
    assert [s["code"] for s in d["by_station"]] == ["P002"]


def test_station_manager_sees_only_own_station_without_sellers(client, org):
    h = org["h"]
    lead(client, h["fr1"], CNPJ_A)
    lead(client, h["fr2"], CNPJ_B)
    d = client.get(
        "/api/v1/analytics",
        headers=h["ger1"],
        params={"station_id": str(org["p2"].id)},  # ignorado: sempre o próprio posto
    ).json()
    assert d["scope"] == "posto"
    assert d["station_id"] == str(org["p1"].id)
    assert d["leads"]["total"] == 1
    assert d["sellers"] == []
    assert [s["code"] for s in d["by_station"]] == ["P001"]


def test_analytics_access(client, org):
    for who in ("ana", "fr1"):
        assert client.get("/api/v1/analytics", headers=org["h"][who]).status_code == 403


def test_empty_period(client, org):
    d = client.get("/api/v1/analytics", headers=org["h"]["admin"], params={"days": 7}).json()
    assert d["leads"]["total"] == 0
    assert d["funnel"]["conversion_rate"] is None
    assert d["timing"]["avg_hours_to_first_action"] is None
