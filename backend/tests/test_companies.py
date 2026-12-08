import pytest

from app.core.permissions import Role

CNPJ_A = "11.222.333/0001-81"
CNPJ_ALNUM = "12.ABC.345/01DE-35"


@pytest.fixture
def seller_headers(make_org, make_user, auth_headers):
    org = make_org()
    seller = make_user(org, email="vendedor@rede-exemplo.example.com", role=Role.VENDEDOR)
    return org, auth_headers(seller)


def test_create_and_get_company(client, seller_headers):
    _, headers = seller_headers
    resp = client.post(
        "/api/v1/companies",
        headers=headers,
        json={
            "cnpj": CNPJ_A,
            "legal_name": "Transportes Exemplo LTDA",
            "trade_name": "  ",
            "zip_code": "80010-000",
            "state": "PR",
            "email": "contato@exemplo.com.br",
        },
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["cnpj"] == "11222333000181"
    assert body["cnpj_formatted"] == CNPJ_A
    assert body["trade_name"] is None  # em branco vira nulo
    assert body["zip_code"] == "80010000"

    got = client.get(f"/api/v1/companies/{body['id']}", headers=headers)
    assert got.status_code == 200


def test_alphanumeric_cnpj_accepted(client, seller_headers):
    _, headers = seller_headers
    resp = client.post(
        "/api/v1/companies",
        headers=headers,
        json={"cnpj": "12.abc.345/01de-35", "legal_name": "Empresa Alfanumérica SA"},
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["cnpj"] == "12ABC34501DE35"


def test_invalid_cnpj_rejected(client, seller_headers):
    _, headers = seller_headers
    resp = client.post(
        "/api/v1/companies",
        headers=headers,
        json={"cnpj": "11.222.333/0001-82", "legal_name": "Inválida"},
    )
    assert resp.status_code == 422


def test_duplicate_cnpj_in_any_format_conflicts(client, seller_headers):
    _, headers = seller_headers
    client.post(
        "/api/v1/companies", headers=headers, json={"cnpj": CNPJ_A, "legal_name": "Empresa A"}
    )
    resp = client.post(
        "/api/v1/companies",
        headers=headers,
        json={"cnpj": "11222333000181", "legal_name": "A de novo"},
    )
    assert resp.status_code == 409
    assert CNPJ_A in resp.json()["detail"]


def test_lookup_by_cnpj(client, seller_headers):
    _, headers = seller_headers
    client.post(
        "/api/v1/companies", headers=headers, json={"cnpj": CNPJ_A, "legal_name": "Empresa A"}
    )

    found = client.get("/api/v1/companies/lookup", headers=headers, params={"cnpj": CNPJ_A})
    assert found.status_code == 200
    assert found.json()["legal_name"] == "Empresa A"

    missing = client.get("/api/v1/companies/lookup", headers=headers, params={"cnpj": CNPJ_ALNUM})
    assert missing.status_code == 404

    invalid = client.get(
        "/api/v1/companies/lookup", headers=headers, params={"cnpj": "11.222.333/0001-82"}
    )
    assert invalid.status_code == 422


def test_search_by_name_and_cnpj(client, seller_headers):
    _, headers = seller_headers
    client.post(
        "/api/v1/companies",
        headers=headers,
        json={"cnpj": CNPJ_A, "legal_name": "Transportes Alfa", "trade_name": "Alfa Log"},
    )
    client.post(
        "/api/v1/companies",
        headers=headers,
        json={"cnpj": CNPJ_ALNUM, "legal_name": "Comércio Beta"},
    )

    def search(q):
        return client.get("/api/v1/companies", headers=headers, params={"q": q}).json()

    assert search("alfa log")["total"] == 1
    assert search("BETA")["items"][0]["legal_name"] == "Comércio Beta"
    assert search("11.222")["total"] == 1
    assert search("abc345")["total"] == 1
    assert search("%")["total"] == 0  # curinga é tratado como texto
    assert search("")["total"] == 2


def test_update_company(client, seller_headers):
    _, headers = seller_headers
    created = client.post(
        "/api/v1/companies",
        headers=headers,
        json={"cnpj": CNPJ_A, "legal_name": "Nome Antigo", "phone": "41 3333-0000"},
    ).json()

    resp = client.patch(
        f"/api/v1/companies/{created['id']}",
        headers=headers,
        json={"legal_name": "Nome Novo", "phone": None, "cnpj": "00000000000000"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["legal_name"] == "Nome Novo"
    assert body["phone"] is None
    assert body["cnpj"] == "11222333000181"  # CNPJ é ignorado na edição


def test_station_staff_cannot_access_companies(
    client, make_org, make_user, make_station, auth_headers
):
    org = make_org()
    frentista = make_user(
        org, email="f@rede-exemplo.example.com", role=Role.FRENTISTA, station=make_station(org)
    )
    resp = client.get("/api/v1/companies", headers=auth_headers(frentista))
    assert resp.status_code == 403


def test_same_cnpj_allowed_in_other_organization(client, make_org, make_user, auth_headers):
    org_a = make_org(slug="a", name="A")
    org_b = make_org(slug="b", name="B")
    ha = auth_headers(make_user(org_a, email="v@a.example.com", role=Role.VENDEDOR))
    hb = auth_headers(make_user(org_b, email="v@b.example.com", role=Role.VENDEDOR))

    created = client.post(
        "/api/v1/companies", headers=ha, json={"cnpj": CNPJ_A, "legal_name": "Empresa A"}
    ).json()
    assert (
        client.post(
            "/api/v1/companies", headers=hb, json={"cnpj": CNPJ_A, "legal_name": "Empresa B"}
        ).status_code
        == 201
    )
    # Org B não enxerga a empresa da org A.
    assert client.get(f"/api/v1/companies/{created['id']}", headers=hb).status_code == 404
    assert client.get("/api/v1/companies", headers=hb).json()["total"] == 1


def test_commercial_form_saved_and_replaced(client, make_org, make_user, auth_headers):
    from app.core.permissions import Role

    org = make_org()
    seller = make_user(org, role=Role.VENDEDOR)
    h = auth_headers(seller)
    company = client.post(
        "/api/v1/companies",
        headers=h,
        json={"cnpj": "11222333000181", "legal_name": "Transportes Ficha Ltda"},
    ).json()
    assert company["commercial_form"] == {}
    assert company["commercial_form_updated_at"] is None

    url = f"/api/v1/companies/{company['id']}/commercial-form"
    r = client.put(
        url,
        headers=h,
        json={"values": {"frota": 12, "segmento": "  Transporte  ", "obs": "", "ativo": True}},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["commercial_form"] == {
        "frota": 12,
        "segmento": "Transporte",
        "obs": None,
        "ativo": True,
    }
    assert body["commercial_form_updated_at"] is not None

    r = client.put(url, headers=h, json={"values": {"frota": 15}})
    assert r.json()["commercial_form"] == {"frota": 15}
    assert client.get(f"/api/v1/companies/{company['id']}", headers=h).json()[
        "commercial_form"
    ] == {"frota": 15}


def test_commercial_form_rejects_bad_input(client, make_org, make_user, make_station, auth_headers):
    from app.core.permissions import Role

    org = make_org()
    seller = make_user(org, role=Role.VENDEDOR)
    company = client.post(
        "/api/v1/companies",
        headers=auth_headers(seller),
        json={"cnpj": "11222333000181", "legal_name": "Transportes Ficha Ltda"},
    ).json()
    url = f"/api/v1/companies/{company['id']}/commercial-form"
    h = auth_headers(seller)
    assert client.put(url, headers=h, json={"values": {"Nome Ruim": "x"}}).status_code == 422
    assert client.put(url, headers=h, json={"values": {"a": "x" * 5001}}).status_code == 422
    assert client.put(url, headers=h, json={"values": {"a": {"nested": 1}}}).status_code == 422

    attendant = make_user(
        org, email="frentista@cf.example.com", role=Role.FRENTISTA, station=make_station(org)
    )
    r = client.put(url, headers=auth_headers(attendant), json={"values": {"a": "x"}})
    assert r.status_code == 403
