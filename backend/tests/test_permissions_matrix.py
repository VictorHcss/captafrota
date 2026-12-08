"""Matriz de permissões: cada perfil × cada área do sistema.

É a "fonte da verdade" de quem acessa o quê. Se uma regra mudar de propósito, mude a
tabela abaixo; se mudar sem querer, este teste falha e avisa.

Legenda: ✔ = permitido (2xx) · ✘ = bloqueado (403)
"""

import pytest

from app.core.permissions import Role

ROLES = [
    "admin",
    "gerente_comercial",
    "vendedor",
    "gerente_posto",
    "chefe_escritorio",
    "chefe_pista",
    "frentista",
]

# área → (método, caminho, perfis permitidos)
MATRIX = {
    "listar usuários": ("GET", "/api/v1/users", {"admin", "gerente_posto"}),
    "equipe do posto": (
        "GET",
        "/api/v1/stations/team",
        {"gerente_posto", "chefe_escritorio", "chefe_pista"},
    ),
    "criar posto": ("POST", "/api/v1/stations", {"admin"}),
    "listar postos": ("GET", "/api/v1/stations", set(ROLES)),
    "listar empresas": ("GET", "/api/v1/companies", {"admin", "gerente_comercial", "vendedor"}),
    "caixa de entrada": ("GET", "/api/v1/board", {"admin", "gerente_comercial", "vendedor"}),
    "funis e etapas": ("GET", "/api/v1/pipelines", {"admin", "gerente_comercial", "vendedor"}),
    "criar etapa": ("POST", "/api/v1/pipelines/{pipeline}/stages", {"admin"}),
    "indicadores": (
        "GET",
        "/api/v1/analytics",
        {"admin", "gerente_comercial", "gerente_posto", "chefe_escritorio", "chefe_pista"},
    ),
    "listar captações": ("GET", "/api/v1/leads", set(ROLES)),
    "registrar captação": ("POST", "/api/v1/leads", set(ROLES)),
    "excluir empresa": ("DELETE", "/api/v1/companies/{company}", {"admin", "gerente_comercial"}),
    "documentos da empresa": (
        "GET",
        "/api/v1/companies/{company}/documents",
        {"admin", "gerente_comercial", "vendedor"},
    ),
}


@pytest.fixture
def env(client, make_org, make_user, make_station, auth_headers):
    org = make_org()
    st = make_station(org)
    headers = {}
    for role in ROLES:
        station = (
            st
            if role in {"gerente_posto", "chefe_escritorio", "chefe_pista", "frentista"}
            else None
        )
        user = make_user(org, email=f"{role}@cf.example.com", role=Role(role), station=station)
        headers[role] = auth_headers(user)
    pipeline = client.get("/api/v1/pipelines", headers=headers["admin"]).json()[0]["id"]
    return {"h": headers, "pipeline": pipeline, "station": str(st.id)}


def body_for(area: str, role: str, env) -> dict | None:
    if area == "criar posto":
        return {"code": f"X-{role}"[:30], "name": "Posto Teste"}
    if area == "criar etapa":
        return {"name": f"Etapa {role}"}
    if area == "registrar captação":
        body = {
            "cnpj": "11.222.333/0001-81",
            "legal_name": "Empresa Teste",
            "qualification": "qualificada",
        }
        if role in {"admin", "gerente_comercial", "vendedor"}:
            body["station_id"] = env["station"]  # comercial informa o posto de origem
        return body
    return None


@pytest.mark.parametrize("area", list(MATRIX))
def test_permission_matrix(client, env, area):
    method, path, allowed = MATRIX[area]
    results = {}
    for role in ROLES:
        url = path.replace("{pipeline}", env["pipeline"])
        if "{company}" in url:
            # Uma empresa nova por tentativa (a exclusão consome a empresa).
            company = client.post(
                "/api/v1/companies",
                headers=env["h"]["admin"],
                json={"cnpj": _cnpj_for(role), "legal_name": f"Empresa {role}"},
            ).json()
            url = url.replace("{company}", company["id"])
        resp = client.request(method, url, headers=env["h"][role], json=body_for(area, role, env))
        results[role] = resp.status_code

    expected = {r: ("✔" if r in allowed else "✘") for r in ROLES}
    got = {r: ("✔" if 200 <= c < 300 else "✘" if c == 403 else f"?{c}") for r, c in results.items()}
    assert got == expected, f"{area}: esperado {expected}, obtido {got} ({results})"


def _cnpj_for(role: str) -> str:
    """CNPJ válido e diferente por perfil (para não colidir na mesma organização)."""
    from app.core.cnpj import _W1, _W2, _dv

    base = f"{ROLES.index(role) + 10:02d}345678" + "0001"
    d1 = _dv(base, _W1)
    d2 = _dv(base + str(d1), _W2)
    return f"{base}{d1}{d2}"


def test_unauthenticated_is_rejected_everywhere(client):
    for method, path, _ in MATRIX.values():
        url = path.replace("{pipeline}", "x").replace("{company}", "x")
        assert client.request(method, url).status_code in (401, 422), url
