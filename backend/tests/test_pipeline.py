import pytest

from app.core.permissions import Role
from app.services.organization import provision_organization

CNPJ_A = "11.222.333/0001-81"
CNPJ_B = "12.ABC.345/01DE-35"


@pytest.fixture
def crm(make_org, make_user, make_station, auth_headers):
    org = make_org()
    p1 = make_station(org, code="P001", name="Posto Centro")
    users = {
        "admin": make_user(org, email="admin@cf.example.com"),
        "gerente": make_user(org, email="gc@cf.example.com", role=Role.GERENTE_COMERCIAL),
        "ana": make_user(org, email="ana@cf.example.com", role=Role.VENDEDOR),
        "bia": make_user(org, email="bia@cf.example.com", role=Role.VENDEDOR),
        "frentista": make_user(org, email="fr@cf.example.com", role=Role.FRENTISTA, station=p1),
    }
    h = {k: auth_headers(u) for k, u in users.items()}
    return {"org": org, "p1": p1, "u": users, "h": h}


def new_lead(client, h, cnpj=CNPJ_A, name="Transportes Exemplo LTDA"):
    resp = client.post(
        "/api/v1/leads",
        headers=h,
        json={"cnpj": cnpj, "legal_name": name, "qualification": "qualificada"},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def board(client, h, **params):
    resp = client.get("/api/v1/board", headers=h, params=params)
    assert resp.status_code == 200, resp.text
    return resp.json()


def column(b, name):
    return next(c for c in b["columns"] if c["stage"]["name"] == name)


def card_for(b, lead_id):
    for c in b["columns"]:
        for card in c["cards"]:
            if card["lead"]["id"] == lead_id:
                return c["stage"]["name"], card
    raise AssertionError("card não encontrado")


# ---------- Criação automática e quadro ----------


def test_every_lead_becomes_card_in_entry_stage(client, crm):
    h = crm["h"]
    lead_new = new_lead(client, h["frentista"])
    lead_existing = new_lead(client, h["frentista"], name="Outro")  # mesmo CNPJ

    b = board(client, h["ana"])
    names = [c["stage"]["name"] for c in b["columns"]]
    assert names == [
        "Novas captações",
        "Em análise",
        "Em negociação",
        "Convertida",
        "Já tem cadastro",
        "Empresa desistiu",
    ]
    entry = column(b, "Novas captações")
    assert entry["total"] == 2
    outcomes = {c["lead"]["id"]: c["lead"]["outcome"] for c in entry["cards"]}
    assert outcomes == {
        lead_new["id"]: "nova_empresa",
        lead_existing["id"]: "empresa_existente",
    }
    card = entry["cards"][0]
    assert card["lead"]["station"]["code"] == "P001"
    assert card["lead"]["created_by"]["full_name"] == "Usuário Teste"
    assert card["company"]["cnpj_formatted"] == CNPJ_A
    assert card["assignee"] is None


def test_board_is_commercial_only(client, crm):
    assert client.get("/api/v1/board", headers=crm["h"]["frentista"]).status_code == 403


def test_card_detail(client, crm):
    h = crm["h"]
    lead = new_lead(client, h["frentista"])
    new_lead(client, h["frentista"], name="De novo")
    _, card = card_for(board(client, h["ana"]), lead["id"])

    detail = client.get(f"/api/v1/deals/{card['id']}", headers=h["ana"]).json()
    assert detail["stage"]["name"] == "Novas captações"
    assert detail["company"]["cnpj_formatted"] == CNPJ_A
    assert detail["lead"]["station"]["name"] == "Posto Centro"
    assert detail["lead"]["documents"] == []
    assert detail["company_leads_count"] == 2
    assert [e["type"] for e in detail["events"]] == ["criado"]


# ---------- Mover, atribuir, observações ----------


def test_move_card_records_history_and_takes_ownership(client, crm):
    h = crm["h"]
    lead = new_lead(client, h["frentista"])
    _, card = card_for(board(client, h["ana"]), lead["id"])
    lost = column(board(client, h["ana"]), "Já tem cadastro")["stage"]["id"]

    resp = client.post(
        f"/api/v1/deals/{card['id']}/move",
        headers=h["ana"],
        json={"stage_id": lost, "note": "Já é cliente no ERP."},
    )
    assert resp.status_code == 200, resp.text
    d = resp.json()
    assert d["stage"]["name"] == "Já tem cadastro"
    assert d["closed_at"] is not None
    assert d["assignee"]["full_name"] == "Usuário Teste"  # Ana assumiu ao mover
    types = [e["type"] for e in d["events"]]
    assert types == ["movido", "atribuido", "criado"]  # mais recente primeiro
    moved = next(e for e in d["events"] if e["type"] == "movido")
    assert (moved["from_stage"], moved["to_stage"]) == ("Novas captações", "Já tem cadastro")
    assert moved["note"] == "Já é cliente no ERP."

    # Reabrir limpa a data de fechamento.
    entry = column(board(client, h["ana"]), "Em análise")["stage"]["id"]
    d = client.post(
        f"/api/v1/deals/{card['id']}/move", headers=h["ana"], json={"stage_id": entry}
    ).json()
    assert d["closed_at"] is None


def test_station_sees_commercial_status(client, crm):
    h = crm["h"]
    lead = new_lead(client, h["frentista"])
    _, card = card_for(board(client, h["ana"]), lead["id"])
    target = column(board(client, h["ana"]), "Em negociação")["stage"]["id"]
    client.post(f"/api/v1/deals/{card['id']}/move", headers=h["ana"], json={"stage_id": target})

    status = client.get(f"/api/v1/leads/{lead['id']}", headers=h["frentista"]).json()["status"]
    assert status["stage_name"] == "Em negociação"
    assert status["assignee_name"] == "Usuário Teste"
    assert status["deal_id"] == card["id"]

    # A listagem também traz a situação (para o painel do posto).
    [item] = client.get("/api/v1/leads", headers=h["frentista"]).json()["items"]
    assert item["status"]["stage_name"] == "Em negociação"
    assert item["status"]["stage_category"] == "aberta"


def test_cannot_move_to_stage_of_other_org(client, crm, db):
    h = crm["h"]
    lead = new_lead(client, h["frentista"])
    _, card = card_for(board(client, h["ana"]), lead["id"])
    other_org, _ = provision_organization(
        db,
        name="Outra Rede",
        slug="outra-rede",
        admin_email="x@outra.example.com",
        admin_name="X",
        admin_password="senha-forte-1",
    )
    from sqlalchemy import select

    from app.models import PipelineStage

    foreign = db.scalar(
        select(PipelineStage.id).where(PipelineStage.organization_id == other_org.id)
    )
    resp = client.post(
        f"/api/v1/deals/{card['id']}/move", headers=h["ana"], json={"stage_id": str(foreign)}
    )
    assert resp.status_code == 422


def test_assignment_rules(client, crm):
    h, u = crm["h"], crm["u"]
    lead = new_lead(client, h["frentista"])
    _, card = card_for(board(client, h["ana"]), lead["id"])
    url = f"/api/v1/deals/{card['id']}/assign"

    # Vendedora assume para si.
    r = client.post(url, headers=h["ana"], json={"assignee_id": str(u["ana"].id)})
    assert r.status_code == 200 and r.json()["assignee"]["id"] == str(u["ana"].id)
    # Não pode passar para outra vendedora…
    assert (
        client.post(url, headers=h["ana"], json={"assignee_id": str(u["bia"].id)}).status_code
        == 422
    )
    # …nem a outra pode liberar card que não é dela.
    assert client.post(url, headers=h["bia"], json={"assignee_id": None}).status_code == 422
    # Gerente comercial redistribui.
    r = client.post(url, headers=h["gerente"], json={"assignee_id": str(u["bia"].id)})
    assert r.json()["assignee"]["id"] == str(u["bia"].id)
    # Responsável precisa ser da área comercial.
    assert (
        client.post(
            url, headers=h["gerente"], json={"assignee_id": str(u["frentista"].id)}
        ).status_code
        == 422
    )

    # Filtros do quadro.
    assert column(board(client, h["bia"], assignee="me"), "Novas captações")["total"] == 1
    assert column(board(client, h["ana"], assignee="me"), "Novas captações")["total"] == 0
    assert column(board(client, h["ana"], assignee="none"), "Novas captações")["total"] == 0

    users = client.get("/api/v1/deals/assignable-users", headers=h["ana"]).json()
    assert {x["role"] for x in users} <= {"admin", "gerente_comercial", "vendedor"}
    assert len(users) == 4


def test_notes(client, crm):
    h = crm["h"]
    lead = new_lead(client, h["frentista"])
    _, card = card_for(board(client, h["ana"]), lead["id"])
    r = client.post(
        f"/api/v1/deals/{card['id']}/notes", headers=h["ana"], json={"text": "Liguei, retornar 2ª"}
    )
    assert r.status_code == 200
    first = r.json()["events"][0]
    assert first["type"] == "observacao" and first["note"] == "Liguei, retornar 2ª"
    assert first["actor"]["full_name"] == "Usuário Teste"
    bad = client.post(f"/api/v1/deals/{card['id']}/notes", headers=h["ana"], json={"text": "  "})
    assert bad.status_code == 422


def test_board_filters(client, crm):
    h = crm["h"]
    new_lead(client, h["frentista"], CNPJ_A, "Alfa Transportes")
    new_lead(client, h["frentista"], CNPJ_B, "Beta Comércio")
    entry = "Novas captações"
    assert column(board(client, h["ana"], q="beta"), entry)["total"] == 1
    assert column(board(client, h["ana"], q="11.222"), entry)["total"] == 1
    assert column(board(client, h["ana"], station_id=str(crm["p1"].id)), entry)["total"] == 2


# ---------- Configuração das etapas (admin) ----------


def pipeline(client, h):
    return client.get("/api/v1/pipelines", headers=h).json()[0]


def test_admin_manages_stages(client, crm):
    h = crm["h"]["admin"]
    p = pipeline(client, h)

    created = client.post(
        f"/api/v1/pipelines/{p['id']}/stages",
        headers=h,
        json={"name": "Crédito reprovado", "color": "#B91C1C", "category": "perdida"},
    )
    assert created.status_code == 201, created.text
    stages = created.json()["stages"]
    assert stages[-1]["name"] == "Crédito reprovado"
    assert stages[-1]["color"] == "#b91c1c"

    dup = client.post(
        f"/api/v1/pipelines/{p['id']}/stages", headers=h, json={"name": "crédito REPROVADO"}
    )
    assert dup.status_code == 409

    new_id = stages[-1]["id"]
    renamed = client.patch(f"/api/v1/stages/{new_id}", headers=h, json={"name": "Sem crédito"})
    assert renamed.json()["stages"][-1]["name"] == "Sem crédito"

    order = [s["id"] for s in stages]
    order.insert(0, order.pop())
    reordered = client.put(
        f"/api/v1/pipelines/{p['id']}/stages/order", headers=h, json={"stage_ids": order}
    )
    assert reordered.json()["stages"][0]["name"] == "Sem crédito"

    bad_order = client.put(
        f"/api/v1/pipelines/{p['id']}/stages/order", headers=h, json={"stage_ids": order[:2]}
    )
    assert bad_order.status_code == 422

    deleted = client.delete(f"/api/v1/stages/{new_id}", headers=h)
    assert deleted.status_code == 200
    assert [s["position"] for s in deleted.json()["stages"]] == list(range(6))


def test_stage_rules(client, crm):
    h = crm["h"]
    p = pipeline(client, h["admin"])
    entry = next(s for s in p["stages"] if s["is_entry"])
    analysis = next(s for s in p["stages"] if s["name"] == "Em análise")
    won = next(s for s in p["stages"] if s["category"] == "ganha")

    # Entrada não pode ser excluída nem virar etapa fechada.
    assert client.delete(f"/api/v1/stages/{entry['id']}", headers=h["admin"]).status_code == 422
    assert (
        client.patch(
            f"/api/v1/stages/{entry['id']}", headers=h["admin"], json={"category": "perdida"}
        ).status_code
        == 422
    )
    # Etapa fechada não pode ser entrada.
    assert (
        client.patch(
            f"/api/v1/stages/{won['id']}", headers=h["admin"], json={"is_entry": True}
        ).status_code
        == 422
    )
    # Trocar a entrada desmarca a anterior.
    r = client.patch(
        f"/api/v1/stages/{analysis['id']}", headers=h["admin"], json={"is_entry": True}
    )
    assert [s["name"] for s in r.json()["stages"] if s["is_entry"]] == ["Em análise"]
    lead = new_lead(client, h["frentista"])
    assert card_for(board(client, h["ana"]), lead["id"])[0] == "Em análise"

    # Etapa com cards não pode ser excluída.
    assert client.delete(f"/api/v1/stages/{entry['id']}", headers=h["admin"]).status_code == 200
    assert client.delete(f"/api/v1/stages/{analysis['id']}", headers=h["admin"]).status_code == 422


def test_only_admin_configures_stages(client, crm):
    h = crm["h"]
    p = pipeline(client, h["ana"])
    stage = p["stages"][1]
    assert (
        client.post(
            f"/api/v1/pipelines/{p['id']}/stages", headers=h["ana"], json={"name": "X etapa"}
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/stages/{stage['id']}", headers=h["gerente"], json={"name": "Y"}
        ).status_code
        == 403
    )


# ---------- SaaS ----------


def test_provisioning_creates_isolated_tenant(client, db, auth_headers):
    org, admin = provision_organization(
        db,
        name="Rede Sul",
        slug="rede-sul",
        admin_email="Admin@RedeSul.example.com",
        admin_name="Admin Sul",
        admin_password="senha-forte-1",
    )
    h = auth_headers(admin, "senha-forte-1")
    me = client.get("/api/v1/auth/me", headers=h).json()
    assert me["organization"] == {"name": "Rede Sul", "slug": "rede-sul"}
    p = pipeline(client, h)
    assert len(p["stages"]) == 6
    assert board(client, h)["columns"][0]["total"] == 0


def test_provisioning_validation(db):
    from app.services.errors import BusinessRuleError, ConflictError

    kwargs = dict(
        name="A", admin_email="a@a.example.com", admin_name="A", admin_password="12345678"
    )
    with pytest.raises(BusinessRuleError):
        provision_organization(db, slug="Inválido!", **kwargs)
    provision_organization(db, slug="rede-a", **kwargs)
    with pytest.raises(ConflictError):
        provision_organization(db, slug="rede-a", **{**kwargs, "admin_email": "b@a.example.com"})
