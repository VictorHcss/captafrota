import os
from collections.abc import Callable, Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import get_db
from app.core.permissions import Role
from app.core.security import hash_password
from app.main import app
from app.models import Base, Organization, Station, User

# Em CI os testes rodam contra PostgreSQL (CF_TEST_DATABASE_URL).
# Localmente, sem a variável, usam SQLite em memória para rodar sem dependências.
TEST_DATABASE_URL = os.environ.get("CF_TEST_DATABASE_URL", "sqlite+pysqlite:///:memory:")

DEFAULT_PASSWORD = "senha-segura-123"


def _make_engine():
    if TEST_DATABASE_URL.startswith("sqlite"):
        return create_engine(
            TEST_DATABASE_URL, connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
    # As tabelas são recriadas a cada teste; sem isso o psycopg reaproveita prepared
    # statements de um esquema antigo ("cached plan must not change result type").
    return create_engine(TEST_DATABASE_URL, connect_args={"prepare_threshold": None})


engine = _make_engine()
TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


@pytest.fixture
def db() -> Iterator[Session]:
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    def override_get_db() -> Iterator[Session]:
        yield db

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def make_org(db: Session) -> Callable[..., Organization]:
    def _make(slug: str = "rede-exemplo", name: str = "Rede Exemplo") -> Organization:
        org = Organization(name=name, slug=slug)
        db.add(org)
        db.commit()
        return org

    return _make


@pytest.fixture
def make_station(db: Session) -> Callable[..., Station]:
    def _make(org: Organization, code: str = "P001", name: str = "Posto Centro") -> Station:
        station = Station(organization_id=org.id, code=code, name=name)
        db.add(station)
        db.commit()
        return station

    return _make


@pytest.fixture
def make_user(db: Session) -> Callable[..., User]:
    def _make(
        org: Organization,
        email: str = "admin@rede-exemplo.example.com",
        role: Role = Role.ADMIN,
        station: Station | None = None,
        password: str = DEFAULT_PASSWORD,
        is_active: bool = True,
    ) -> User:
        user = User(
            organization_id=org.id,
            email=email,
            full_name="Usuário Teste",
            password_hash=hash_password(password),
            role=role,
            station_id=station.id if station else None,
            is_active=is_active,
        )
        db.add(user)
        db.commit()
        return user

    return _make


@pytest.fixture
def auth_headers(client: TestClient) -> Callable[[User], dict[str, str]]:
    def _headers(user: User, password: str = DEFAULT_PASSWORD) -> dict[str, str]:
        resp = client.post("/api/v1/auth/login", json={"email": user.email, "password": password})
        assert resp.status_code == 200, resp.text
        return {"Authorization": f"Bearer {resp.json()['access_token']}"}

    return _headers
