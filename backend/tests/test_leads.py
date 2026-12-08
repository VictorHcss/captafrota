import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import update

from app.core.permissions import Role
from app.integrations.storage import LocalFileStorage, get_storage
from app.main import app
from app.models import Lead

CNPJ_A = "11.222.333/0001-81"
CNPJ_B = "12.ABC.345/01DE-35"
PDF = b"%PDF-1.7\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


@pytest.fixture
def storage(tmp_path):
    s = LocalFileStorage(tmp_path)
    app.dependency_overrides[get_storage] = lambda: s
    yield s
    app.dependency_overrides.pop(get_storage, None)


@pytest.fixture
def world(make_org, make_user, make_station, auth_headers):
    """Organização com 2 postos e um usuário de cada perfil relevante."""
    org = make_org()
    p1 = make_station(org, code="P001", name="Posto Centro")
    p2 = make_station(org, code="P002", name="Posto Norte")
    users = {
        "admin": make_user(org, email="admin@cf.example.com"),
        "vendedor": make_user(org, email="vend@cf.example.com", role=Role.VENDEDOR),
        "gerente_p1": make_user(
            org, email="ger1@cf.example.com", role=Role.GERENTE_POSTO, station=p1
        ),
        "frentista_p1": make_user(org, email="fr1@cf.example.com", role=Role.FRENTISTA, station=p1),
        "chefe_p1": make_user(org, email="ch1@cf.example.com", role=Role.CHEFE_PISTA, station=p1),
        "frentista_p2": make_user(org, email="fr2@cf.example.com", role=Role.FRENTISTA, station=p2),
    }
    headers = {k: auth_headers(u) for k, u in users.items()}
    return {"org": org, "p1": p1, "p2": p2, "users": users, "h": headers}


def lead_payload(cnpj=CNPJ_A, **extra):
    return {
        "cnpj": cnpj,
        "legal_name": "Transportes Exemplo LTDA",
        "qualification": "qualificada",
        **extra,
    }


def test_new_company_creates_company_and_lead(client, world):
    h = world["h"]
    resp = client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload())
    assert resp.status_code == 201, resp.text
    lead = resp.json()
    assert lead["outcome"] == "nova_empresa"
    assert lead["station"]["code"] == "P001"
    assert lead["created_by"]["id"] == str(world["users"]["frentista_p1"].id)
    assert lead["company"]["cnpj_formatted"] == CNPJ_A
    assert lead["documents"] == []

    # A empresa foi criada no cadastro central.
    found = client.get("/api/v1/companies/lookup", headers=h["vendedor"], params={"cnpj": CNPJ_A})
    assert found.status_code == 200
    assert found.json()["id"] == lead["company"]["id"]


def test_existing_company_registers_without_duplicating(client, world):
    h = world["h"]
    first = client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload()).json()
    second = client.post(
        "/api/v1/leads",
        headers=h["frentista_p2"],
        json=lead_payload(cnpj="11222333000181", legal_name="Outro Nome Qualquer"),
    )
    assert second.status_code == 201
    body = second.json()
    assert body["outcome"] == "empresa_existente"
    assert body["company"]["id"] == first["company"]["id"]
    # A ficha da empresa não foi alterada pela segunda captação.
    assert body["company"]["legal_name"] == "Transportes Exemplo LTDA"
    # Mas a captação guarda o que foi informado.
    assert body["legal_name"] == "Outro Nome Qualquer"

    companies = client.get("/api/v1/companies", headers=h["vendedor"]).json()
    assert companies["total"] == 1

    history = client.get(
        "/api/v1/leads", headers=h["vendedor"], params={"company_id": first["company"]["id"]}
    ).json()
    assert history["total"] == 2


def test_station_staff_cannot_choose_other_station(client, world):
    resp = client.post(
        "/api/v1/leads",
        headers=world["h"]["frentista_p1"],
        json=lead_payload(station_id=str(world["p2"].id)),
    )
    assert resp.status_code == 201
    assert resp.json()["station"]["code"] == "P001"


def test_commercial_must_inform_station(client, world):
    h = world["h"]["vendedor"]
    assert client.post("/api/v1/leads", headers=h, json=lead_payload()).status_code == 422
    resp = client.post(
        "/api/v1/leads", headers=h, json=lead_payload(station_id=str(world["p2"].id))
    )
    assert resp.status_code == 201
    assert resp.json()["station"]["code"] == "P002"


def test_inactive_station_blocks_lead(client, world):
    client.patch(
        f"/api/v1/stations/{world['p1'].id}", headers=world["h"]["admin"], json={"is_active": False}
    )
    resp = client.post("/api/v1/leads", headers=world["h"]["frentista_p1"], json=lead_payload())
    assert resp.status_code == 422
    assert "inativo" in resp.json()["detail"]


def test_invalid_cnpj_rejected(client, world):
    resp = client.post(
        "/api/v1/leads",
        headers=world["h"]["frentista_p1"],
        json=lead_payload(cnpj="11.222.333/0001-82"),
    )
    assert resp.status_code == 422


def test_check_cnpj(client, world):
    h = world["h"]["frentista_p1"]
    client.post("/api/v1/leads", headers=h, json=lead_payload())

    def check(cnpj):
        return client.get("/api/v1/leads/check-cnpj", headers=h, params={"cnpj": cnpj}).json()

    assert check(CNPJ_A) == {
        "cnpj": "11222333000181",
        "cnpj_formatted": CNPJ_A,
        "valid": True,
        "exists": True,
    }
    assert check(CNPJ_B)["exists"] is False
    assert check("123")["valid"] is False


def test_visibility_by_role(client, world):
    h = world["h"]
    client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload(CNPJ_A))
    client.post("/api/v1/leads", headers=h["chefe_p1"], json=lead_payload(CNPJ_B))
    client.post("/api/v1/leads", headers=h["frentista_p2"], json=lead_payload(CNPJ_A))

    def total(who):
        return client.get("/api/v1/leads", headers=h[who]).json()["total"]

    assert total("admin") == 3
    assert total("vendedor") == 3
    assert total("gerente_p1") == 2  # as duas do posto P001
    assert total("chefe_p1") == 2  # supervisor do posto também vê as duas
    assert total("frentista_p1") == 1  # só a própria
    assert total("frentista_p2") == 1


def test_cannot_open_lead_of_others(client, world):
    h = world["h"]
    lead = client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload()).json()
    assert client.get(f"/api/v1/leads/{lead['id']}", headers=h["frentista_p2"]).status_code == 404
    # Chefe de pista é supervisor do posto: acompanha as captações dos frentistas.
    assert client.get(f"/api/v1/leads/{lead['id']}", headers=h["chefe_p1"]).status_code == 200
    assert client.get(f"/api/v1/leads/{lead['id']}", headers=h["gerente_p1"]).status_code == 200
    assert client.get(f"/api/v1/leads/{lead['id']}", headers=h["vendedor"]).status_code == 200


def test_filters_and_search(client, world):
    h = world["h"]
    client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload(CNPJ_A))
    client.post(
        "/api/v1/leads",
        headers=h["frentista_p2"],
        json=lead_payload(CNPJ_A, legal_name="Alfa Transportes"),
    )
    client.post(
        "/api/v1/leads",
        headers=h["frentista_p2"],
        json=lead_payload(CNPJ_B, legal_name="Beta Comércio"),
    )

    def total(**params):
        return client.get("/api/v1/leads", headers=h["vendedor"], params=params).json()["total"]

    assert total(outcome="nova_empresa") == 2
    assert total(outcome="empresa_existente") == 1
    assert total(station_id=str(world["p2"].id)) == 2
    assert total(q="beta") == 1
    assert total(q="abc345") == 1


def test_most_recent_first(client, world, db):
    h = world["h"]["frentista_p1"]
    old = client.post("/api/v1/leads", headers=h, json=lead_payload(CNPJ_A)).json()
    new = client.post("/api/v1/leads", headers=h, json=lead_payload(CNPJ_B)).json()
    # Horários explícitos: no SQLite o relógio do banco tem resolução de segundos.
    base = datetime(2026, 11, 1, 12, 0, tzinfo=UTC)
    db.execute(update(Lead).where(Lead.id == uuid.UUID(old["id"])).values(created_at=base))
    db.execute(
        update(Lead)
        .where(Lead.id == uuid.UUID(new["id"]))
        .values(created_at=base + timedelta(minutes=5))
    )
    db.commit()

    items = client.get("/api/v1/leads", headers=h).json()["items"]
    assert [i["id"] for i in items] == [new["id"], old["id"]]


def test_stats(client, world):
    h = world["h"]
    client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload(CNPJ_A))
    client.post("/api/v1/leads", headers=h["frentista_p2"], json=lead_payload(CNPJ_A))
    client.post("/api/v1/leads", headers=h["frentista_p2"], json=lead_payload(CNPJ_B))

    stats = client.get("/api/v1/leads/stats", headers=h["vendedor"]).json()
    assert stats == {"days": 30, "total": 3, "new_company": 2, "existing_company": 1}
    mine = client.get("/api/v1/leads/stats", headers=h["frentista_p1"]).json()
    assert mine["total"] == 1


# ---------- Documentos ----------


def upload(client, headers, lead_id, content, name="cartao-cnpj.pdf"):
    return client.post(
        f"/api/v1/leads/{lead_id}/documents",
        headers=headers,
        files={"file": (name, content, "application/octet-stream")},
    )


def test_upload_and_download_document(client, world, storage):
    h = world["h"]
    lead = client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload()).json()

    resp = upload(client, h["frentista_p1"], lead["id"], PDF, name="../../etc/Cartão CNPJ.pdf")
    assert resp.status_code == 201, resp.text
    doc = resp.json()
    assert doc["content_type"] == "application/pdf"
    assert doc["original_name"] == "Cartão CNPJ.pdf"  # sem caminho
    assert doc["size_bytes"] == len(PDF)

    detail = client.get(f"/api/v1/leads/{lead['id']}", headers=h["vendedor"]).json()
    assert [d["id"] for d in detail["documents"]] == [doc["id"]]

    dl = client.get(f"/api/v1/leads/{lead['id']}/documents/{doc['id']}", headers=h["vendedor"])
    assert dl.status_code == 200
    assert dl.content == PDF
    assert dl.headers["content-type"] == "application/pdf"
    assert "attachment" in dl.headers["content-disposition"]

    # Quem não vê a captação não baixa o documento.
    denied = client.get(
        f"/api/v1/leads/{lead['id']}/documents/{doc['id']}", headers=h["frentista_p2"]
    )
    assert denied.status_code == 404


def test_upload_detects_real_type(client, world, storage):
    h = world["h"]["frentista_p1"]
    lead = client.post("/api/v1/leads", headers=h, json=lead_payload()).json()

    # Imagem enviada com nome .pdf: vale o conteúdo.
    resp = upload(client, h, lead["id"], PNG, name="foto.pdf")
    assert resp.status_code == 201
    assert resp.json()["content_type"] == "image/png"

    # Executável disfarçado é recusado.
    bad = upload(client, h, lead["id"], b"MZ\x90\x00" + b"\x00" * 100, name="documento.pdf")
    assert bad.status_code == 422
    assert "Formato não aceito" in bad.json()["detail"]

    empty = upload(client, h, lead["id"], b"", name="vazio.pdf")
    assert empty.status_code == 422


def test_upload_size_limit(client, world, storage, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "max_upload_mb", 1)
    h = world["h"]["frentista_p1"]
    lead = client.post("/api/v1/leads", headers=h, json=lead_payload()).json()
    big = b"%PDF-" + b"0" * (1024 * 1024)
    resp = upload(client, h, lead["id"], big)
    assert resp.status_code == 422
    assert "1 MB" in resp.json()["detail"]


def test_upload_to_invisible_lead_is_404(client, world, storage):
    h = world["h"]
    lead = client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload()).json()
    assert upload(client, h["frentista_p2"], lead["id"], PDF).status_code == 404


def test_storage_rejects_path_traversal(tmp_path):
    s = LocalFileStorage(tmp_path)
    with pytest.raises(ValueError):
        s.path_for("../fora.txt")


# ---------- Formulário "Nova indicação de cliente" (v0.3) ----------


def test_form_fields_are_saved_and_returned(client, world):
    h = world["h"]
    resp = client.post(
        "/api/v1/leads",
        headers=h["frentista_p1"],
        json=lead_payload(
            qualification="nao_qualificada",
            contact_name="Carlos (frota)",
            phone="(41) 99999-0000",
            secondary_phone="(41) 3333-0000",
            frequent_highway=True,
            interest_level="alto",
        ),
    )
    assert resp.status_code == 201, resp.text
    lead = resp.json()
    assert lead["qualification"] == "nao_qualificada"
    assert lead["secondary_phone"] == "(41) 3333-0000"
    assert lead["frequent_highway"] is True
    assert lead["interest_level"] == "alto"
    # Sem escolher, o responsável é quem registrou.
    assert lead["referred_by"]["id"] == str(world["users"]["frentista_p1"].id)
    # Nenhum documento ainda: contrato social e 2 CRLVs pendentes.
    assert lead["missing_documents"] == {"contrato_social": 1, "crlv": 2}


def test_qualification_is_required_and_validated(client, world):
    h = world["h"]
    body = lead_payload()
    del body["qualification"]
    assert client.post("/api/v1/leads", headers=h["frentista_p1"], json=body).status_code == 422
    bad = lead_payload(interest_level="altissimo")
    assert client.post("/api/v1/leads", headers=h["frentista_p1"], json=bad).status_code == 422


def test_supervisor_registers_on_behalf_of_attendant(client, world):
    h, u = world["h"], world["users"]
    resp = client.post(
        "/api/v1/leads",
        headers=h["gerente_p1"],
        json=lead_payload(referred_by_id=str(u["frentista_p1"].id)),
    )
    assert resp.status_code == 201, resp.text
    lead = resp.json()
    assert lead["created_by"]["id"] == str(u["gerente_p1"].id)
    assert lead["referred_by"]["id"] == str(u["frentista_p1"].id)
    # O frentista passa a ver a indicação feita em nome dele.
    mine = client.get("/api/v1/leads", headers=h["frentista_p1"]).json()
    assert lead["id"] in [i["id"] for i in mine["items"]]


def test_referrer_must_be_active_staff_of_the_origin_station(client, world, db):
    h, u = world["h"], world["users"]
    other_station = lead_payload(referred_by_id=str(u["frentista_p2"].id))
    r = client.post("/api/v1/leads", headers=h["gerente_p1"], json=other_station)
    assert r.status_code == 422 and "posto de origem" in r.json()["detail"]
    unknown = lead_payload(referred_by_id=str(uuid.uuid4()))
    assert client.post("/api/v1/leads", headers=h["gerente_p1"], json=unknown).status_code == 422

    u["chefe_p1"].is_active = False
    db.commit()
    inactive = lead_payload(referred_by_id=str(u["chefe_p1"].id))
    assert client.post("/api/v1/leads", headers=h["gerente_p1"], json=inactive).status_code == 422


def test_attendant_cannot_register_on_behalf_of_someone_else(client, world):
    h, u = world["h"], world["users"]
    body = lead_payload(referred_by_id=str(u["chefe_p1"].id))
    r = client.post("/api/v1/leads", headers=h["frentista_p1"], json=body)
    assert r.status_code == 422 and "próprio nome" in r.json()["detail"]


def test_document_categories_track_what_is_missing(client, world, storage):
    h = world["h"]
    lead = client.post("/api/v1/leads", headers=h["frentista_p1"], json=lead_payload()).json()

    def send(category):
        return client.post(
            f"/api/v1/leads/{lead['id']}/documents",
            headers=h["frentista_p1"],
            files={"file": ("doc.pdf", PDF, "application/pdf")},
            data={"category": category},
        )

    assert send("contrato_social").json()["category"] == "contrato_social"
    assert send("crlv").status_code == 201
    detail = client.get(f"/api/v1/leads/{lead['id']}", headers=h["vendedor"]).json()
    assert detail["missing_documents"] == {"crlv": 1}
    assert send("crlv").status_code == 201
    assert send("invalida").status_code == 422
    detail = client.get(f"/api/v1/leads/{lead['id']}", headers=h["vendedor"]).json()
    assert detail["missing_documents"] == {}
    # Sem categoria continua aceito (como antes), registrado como "outro".
    assert upload(client, h["frentista_p1"], lead["id"], PDF).json()["category"] == "outro"
