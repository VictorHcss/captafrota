"""Documentos de empresas: envio, categorias, versões, arquivamento, download e isolamento."""

import pytest

from app.core.permissions import Role
from app.integrations.storage import LocalFileStorage, get_storage
from app.main import app

CNPJ_A = "11.222.333/0001-81"
CNPJ_B = "12.ABC.345/01DE-35"
PDF_V1 = b"%PDF-1.4\n% versao 1\n%%EOF"
PDF_V2 = b"%PDF-1.4\n% versao 2 assinada\n%%EOF"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16


@pytest.fixture
def storage(tmp_path):
    s = LocalFileStorage(tmp_path)
    app.dependency_overrides[get_storage] = lambda: s
    yield s
    app.dependency_overrides.pop(get_storage, None)


@pytest.fixture
def ctx(client, make_org, make_user, make_station, auth_headers):
    org = make_org()
    st = make_station(org)
    u = {
        "admin": make_user(org, email="admin@cf.example.com"),
        "gc": make_user(org, email="gc@cf.example.com", role=Role.GERENTE_COMERCIAL),
        "ana": make_user(org, email="ana@cf.example.com", role=Role.VENDEDOR),
        "ger": make_user(org, email="ger@cf.example.com", role=Role.GERENTE_POSTO, station=st),
        "fr": make_user(org, email="fr@cf.example.com", role=Role.FRENTISTA, station=st),
    }
    h = {k: auth_headers(v) for k, v in u.items()}
    company = client.post(
        "/api/v1/companies",
        headers=h["ana"],
        json={"cnpj": CNPJ_A, "legal_name": "Empresa A", "qualification": "qualificada"},
    ).json()
    return {"h": h, "u": u, "company": company, "org": org}


def upload(client, h, company_id, content=PDF_V1, category="contrato_social", title=None):
    data = {"category": category}
    if title:
        data["title"] = title
    return client.post(
        f"/api/v1/companies/{company_id}/documents",
        headers=h,
        data=data,
        files={"file": ("contrato.pdf", content, "application/pdf")},
    )


def test_upload_lists_by_category_with_author(client, ctx, storage):
    h, cid = ctx["h"], ctx["company"]["id"]
    r = upload(client, h["ana"], cid)
    assert r.status_code == 201, r.text
    doc = r.json()
    assert doc["category"] == "contrato_social"
    assert doc["title"] == "Contrato social"  # título padrão = nome da categoria
    [v1] = doc["versions"]
    assert v1["version"] == 1
    assert v1["uploaded_by"]["id"] == str(ctx["u"]["ana"].id)
    assert v1["content_type"] == "application/pdf"

    listing = client.get(f"/api/v1/companies/{cid}/documents", headers=h["gc"]).json()
    assert [d["id"] for d in listing["documents"]] == [doc["id"]]
    assert listing["categories"]["cartao_cnpj"] == "Cartão CNPJ"


def test_replace_keeps_history(client, ctx, storage):
    h, cid = ctx["h"], ctx["company"]["id"]
    doc = upload(client, h["ana"], cid).json()
    r = client.post(
        f"/api/v1/companies/{cid}/documents/{doc['id']}/versions",
        headers=h["gc"],
        data={"note": "Versão assinada"},
        files={"file": ("contrato-assinado.pdf", PDF_V2, "application/pdf")},
    )
    assert r.status_code == 201, r.text
    versions = r.json()["versions"]
    assert [v["version"] for v in versions] == [2, 1]  # atual primeiro
    assert versions[0]["note"] == "Versão assinada"
    assert versions[0]["uploaded_by"]["id"] == str(ctx["u"]["gc"].id)

    # As duas versões continuam baixáveis, cada uma com seu conteúdo.
    for v, expected in zip(versions, [PDF_V2, PDF_V1], strict=True):
        dl = client.get(
            f"/api/v1/companies/{cid}/documents/{doc['id']}/versions/{v['id']}/download",
            headers=h["ana"],
        )
        assert dl.status_code == 200
        assert dl.content == expected
        assert "attachment" in dl.headers["content-disposition"]
        assert dl.headers["x-content-type-options"] == "nosniff"


def test_rename_and_recategorize(client, ctx, storage):
    h, cid = ctx["h"], ctx["company"]["id"]
    doc = upload(client, h["ana"], cid, content=PNG, category="outros").json()
    r = client.patch(
        f"/api/v1/companies/{cid}/documents/{doc['id']}",
        headers=h["ana"],
        json={"title": "Foto da fachada", "category": "comprovante_endereco"},
    )
    assert r.json()["title"] == "Foto da fachada"
    assert r.json()["category"] == "comprovante_endereco"


def test_archive_and_restore_only_managers(client, ctx, storage):
    h, cid = ctx["h"], ctx["company"]["id"]
    doc = upload(client, h["ana"], cid).json()
    base = f"/api/v1/companies/{cid}/documents/{doc['id']}"

    assert client.post(f"{base}/archive", headers=h["ana"]).status_code == 403
    assert client.post(f"{base}/archive", headers=h["gc"]).status_code == 200

    listing = client.get(f"/api/v1/companies/{cid}/documents", headers=h["ana"]).json()
    assert listing["documents"] == []
    archived = client.get(
        f"/api/v1/companies/{cid}/documents", headers=h["ana"], params={"include_archived": True}
    ).json()
    assert archived["documents"][0]["archived_at"] is not None

    # Arquivado não recebe nova versão até ser restaurado.
    r = client.post(
        f"{base}/versions",
        headers=h["ana"],
        files={"file": ("x.pdf", PDF_V2, "application/pdf")},
    )
    assert r.status_code == 422
    assert client.post(f"{base}/restore", headers=h["admin"]).status_code == 200


def test_validation(client, ctx, storage):
    h, cid = ctx["h"], ctx["company"]["id"]
    bad = upload(client, h["ana"], cid, content=b"MZ\x90\x00 executavel")
    assert bad.status_code == 422 and "Formato não aceito" in bad.json()["detail"]
    assert upload(client, h["ana"], cid, content=b"").status_code == 422
    assert upload(client, h["ana"], cid, category="inexistente").status_code == 422


def test_station_staff_cannot_access_company_documents(client, ctx, storage):
    h, cid = ctx["h"], ctx["company"]["id"]
    upload(client, h["ana"], cid)
    for who in ("ger", "fr"):
        assert client.get(f"/api/v1/companies/{cid}/documents", headers=h[who]).status_code == 403
        assert upload(client, h[who], cid).status_code == 403


def test_documents_are_isolated_between_companies_and_organizations(
    client, ctx, storage, make_org, make_user, auth_headers
):
    h, cid = ctx["h"], ctx["company"]["id"]
    doc = upload(client, h["ana"], cid).json()
    other_company = client.post(
        "/api/v1/companies", headers=h["ana"], json={"cnpj": CNPJ_B, "legal_name": "Empresa B"}
    ).json()
    vid = doc["versions"][0]["id"]

    # Mesmo documento pedido pelo caminho de outra empresa: não existe.
    url = f"/api/v1/companies/{other_company['id']}/documents/{doc['id']}/versions/{vid}/download"
    assert client.get(url, headers=h["ana"]).status_code == 404

    # Usuário de outra organização (outro cliente do SaaS) não enxerga nada.
    org2 = make_org(slug="outra", name="Outra Rede")
    intruder = auth_headers(make_user(org2, email="v@outra.example.com", role=Role.VENDEDOR))
    real = f"/api/v1/companies/{cid}/documents/{doc['id']}/versions/{vid}/download"
    assert client.get(real, headers=intruder).status_code == 404
    assert client.get(f"/api/v1/companies/{cid}/documents", headers=intruder).status_code == 404


def test_lead_documents_appear_in_company(client, ctx, storage):
    h = ctx["h"]
    lead = client.post(
        "/api/v1/leads",
        headers=h["fr"],
        json={"cnpj": CNPJ_A, "legal_name": "Empresa A", "qualification": "qualificada"},
    ).json()
    client.post(
        f"/api/v1/leads/{lead['id']}/documents",
        headers=h["fr"],
        files={"file": ("cartao.pdf", PDF_V1, "application/pdf")},
    )
    listing = client.get(
        f"/api/v1/companies/{ctx['company']['id']}/documents", headers=h["ana"]
    ).json()
    [ref] = listing["from_leads"]
    assert ref["original_name"] == "cartao.pdf"
    assert ref["lead_id"] == lead["id"]
    assert ref["station_code"] == "P001"


# ---------- Exclusão de empresas ----------


def test_delete_company_without_leads_removes_documents(client, ctx, storage):
    h, cid = ctx["h"], ctx["company"]["id"]
    upload(client, h["ana"], cid)
    assert list(storage.base.rglob("*.pdf"))

    assert client.delete(f"/api/v1/companies/{cid}", headers=h["ana"]).status_code == 403
    r = client.delete(f"/api/v1/companies/{cid}", headers=h["gc"])
    assert r.status_code == 204
    assert client.get(f"/api/v1/companies/{cid}", headers=h["gc"]).status_code == 404
    assert list(storage.base.rglob("*.pdf")) == []  # arquivos apagados do disco


def test_delete_company_with_leads_is_blocked(client, ctx, storage):
    h = ctx["h"]
    client.post(
        "/api/v1/leads",
        headers=h["fr"],
        json={"cnpj": CNPJ_A, "legal_name": "Empresa A", "qualification": "qualificada"},
    )
    r = client.delete(f"/api/v1/companies/{ctx['company']['id']}", headers=h["admin"])
    assert r.status_code == 409
    assert "histórico" in r.json()["detail"]
