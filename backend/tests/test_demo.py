from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select

from app.core.cnpj import is_valid_cnpj
from app.integrations.storage import LocalFileStorage
from app.models import (
    Company,
    CompanyDocumentVersion,
    Deal,
    DealEvent,
    Lead,
    LeadDocument,
    Organization,
    User,
)
from app.services.demo import DEMO_SLUG, reset_demo, seed_demo
from app.services.errors import ConflictError

NOW = datetime(2026, 11, 30, 12, 0, tzinfo=UTC)


def aware(dt):
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


@pytest.fixture
def storage(tmp_path):
    return LocalFileStorage(tmp_path)


def seed(db, storage, **kw):
    return seed_demo(
        db, password="demo-senha-1", storage=storage, stations=3, leads=40, now=NOW, **kw
    )


def test_seed_creates_consistent_data(db, storage):
    s = seed(db, storage)
    assert s.stations == 3
    assert s.leads == 40
    assert sum(s.deals_by_stage.values()) == 40

    org = db.scalar(select(Organization).where(Organization.slug == DEMO_SLUG))
    leads = list(db.scalars(select(Lead).where(Lead.organization_id == org.id)))
    deals = {d.lead_id: d for d in db.scalars(select(Deal).where(Deal.organization_id == org.id))}

    # Toda captação tem card; nada no futuro; CNPJs válidos e únicos por empresa.
    assert set(deals) == {lead.id for lead in leads}
    for lead in leads:
        assert aware(lead.created_at) <= NOW
        d = deals[lead.id]
        assert aware(d.stage_entered_at) >= aware(lead.created_at)
    cnpjs = list(db.scalars(select(Company.cnpj).where(Company.organization_id == org.id)))
    assert len(cnpjs) == len(set(cnpjs)) and all(is_valid_cnpj(c) for c in cnpjs)

    # Histórico em ordem cronológica e dentro do período.
    for d in deals.values():
        times = [
            aware(t)
            for t in db.scalars(
                select(DealEvent.created_at)
                .where(DealEvent.deal_id == d.id)
                .order_by(DealEvent.created_at)
            )
        ]
        assert times and times[0] == aware(d.created_at) and times[-1] <= NOW

    # Há casos de duplicidade, cards abertos e fechados, e documentos em disco.
    assert any(lead.outcome.value == "empresa_existente" for lead in leads)
    assert any(d.closed_at is None for d in deals.values())
    docs = list(db.scalars(select(LeadDocument).where(LeadDocument.organization_id == org.id)))
    assert len(docs) == s.documents
    assert all(storage.path_for(doc.storage_key).is_file() for doc in docs)

    # Empresas com endereço completo e marcadas como fictícias; documentos com versões.
    companies = list(db.scalars(select(Company).where(Company.organization_id == org.id)))
    assert all(c.street and c.number and c.zip_code and c.district for c in companies)
    assert all("fictícios" in (c.notes or "") for c in companies)
    versions = list(
        db.scalars(
            select(CompanyDocumentVersion).where(CompanyDocumentVersion.organization_id == org.id)
        )
    )
    assert len(versions) == s.company_documents > 0
    assert all(storage.path_for(v.storage_key).is_file() for v in versions)


def test_seed_users_can_log_in(client, db, storage):
    seed(db, storage)
    r = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@rede-demo.example.com", "password": "demo-senha-1"},
    )
    assert r.status_code == 200
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    a = client.get("/api/v1/analytics", headers=h, params={"days": 365}).json()
    assert a["leads"]["total"] > 0
    board = client.get("/api/v1/board", headers=h).json()
    assert sum(c["total"] for c in board["columns"]) == 40


def test_seed_requires_reset_and_reset_cleans_everything(db, storage):
    s1 = seed(db, storage)
    with pytest.raises(ConflictError):
        seed(db, storage)
    s2 = seed(db, storage, reset=True)
    assert s2.organization_id != s1.organization_id
    assert db.scalar(select(func.count()).select_from(Organization)) == 1

    assert reset_demo(db, storage) is True
    assert db.scalar(select(func.count()).select_from(User)) == 0
    assert db.scalar(select(func.count()).select_from(Lead)) == 0
    assert list(storage.base.rglob("*.pdf")) == []


def test_seed_is_deterministic(db, storage):
    a = seed(db, storage)
    b = seed(db, storage, reset=True)
    assert a.deals_by_stage == b.deals_by_stage


def test_seed_refuses_production(db, storage, monkeypatch):
    from app.core.config import get_settings
    from app.services.errors import BusinessRuleError

    monkeypatch.setattr(get_settings(), "environment", "production")
    with pytest.raises(BusinessRuleError):
        seed(db, storage)
