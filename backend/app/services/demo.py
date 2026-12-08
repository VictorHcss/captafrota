"""Dados fictícios para demonstração.

Cria a organização "Rede Demo" com postos, equipe, empresas, captações e cards
espalhados pelo funil nos últimos meses, com histórico coerente (assumir, mover,
observações) para que painéis e indicadores mostrem algo realista.

Tudo é fictício: nomes gerados, CNPJs válidos mas aleatórios, e-mails em
`*.example.com`. Determinístico (semente fixa) para que a demonstração seja
reproduzível. Nunca roda com CF_ENVIRONMENT=production.
"""

import random
import string
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.cnpj import _W1, _W2, _dv
from app.core.config import get_settings
from app.core.permissions import Role
from app.core.security import hash_password
from app.integrations.storage import FileStorage
from app.models import (
    Company,
    CompanyDocument,
    CompanyDocumentVersion,
    Deal,
    DealEvent,
    DealEventType,
    DocumentCategory,
    InterestLevel,
    Lead,
    LeadDocument,
    LeadDocumentCategory,
    LeadOutcome,
    LeadQualification,
    Organization,
    Pipeline,
    PipelineStage,
    Station,
    User,
)
from app.schemas.company_document import CATEGORY_LABELS
from app.services.errors import BusinessRuleError, ConflictError
from app.services.organization import provision_organization

DEMO_SLUG = "rede-demo"
DEMO_NAME = "Rede Demo"
DEMO_DOMAIN = "rede-demo.example.com"

FIRST_NAMES = [
    "Ana",
    "Bruno",
    "Carla",
    "Diego",
    "Eduarda",
    "Felipe",
    "Gabriela",
    "Heitor",
    "Isabela",
    "João",
    "Karina",
    "Lucas",
    "Mariana",
    "Nicolas",
    "Olívia",
    "Paulo",
    "Renata",
    "Samuel",
    "Tatiane",
    "Vinícius",
    "Yasmin",
    "André",
    "Beatriz",
    "Caio",
    "Débora",
    "Fábio",
    "Giovana",
    "Igor",
    "Juliana",
    "Leandro",
    "Patrícia",
    "Rafael",
    "Sabrina",
    "Thiago",
    "Vanessa",
]
LAST_NAMES = [
    "Almeida",
    "Barbosa",
    "Cardoso",
    "Dias",
    "Fernandes",
    "Gomes",
    "Lima",
    "Martins",
    "Nunes",
    "Oliveira",
    "Pereira",
    "Ribeiro",
    "Santos",
    "Teixeira",
    "Vieira",
    "Rocha",
    "Moreira",
    "Correia",
    "Castro",
    "Araújo",
    "Batista",
    "Freitas",
    "Mendes",
    "Pinto",
]
COMPANY_KIND = [
    "Transportes",
    "Logística",
    "Distribuidora",
    "Construtora",
    "Agropecuária",
    "Comércio de",
    "Mudanças",
    "Locadora",
    "Frigorífico",
    "Cerâmica",
    "Madeireira",
    "Expresso",
]
COMPANY_CORE = [
    "Horizonte",
    "Serra Azul",
    "Rio Claro",
    "Boa Vista",
    "Planalto",
    "Vale Verde",
    "Litoral",
    "Pinheirais",
    "Araucária",
    "Bandeirantes",
    "Iguaçu",
    "Campos Gerais",
    "Três Rios",
    "Santa Clara",
    "São Jorge",
    "Nova Era",
    "Primavera",
    "Monte Alto",
    "Cruzeiro",
    "Aurora",
    "Atlântico",
    "Paraná",
    "Sul Cargas",
    "Rota 116",
    "Ponta Grossa",
    "Tibagi",
    "Itajaí",
]
COMPANY_SUFFIX = ["LTDA", "EIRELI", "S.A.", "ME", "LTDA EPP"]
STREETS = [
    "Rua XV de Novembro",
    "Avenida Brasil",
    "Rua das Flores",
    "Avenida das Indústrias",
    "Rodovia BR-277, km",
    "Rua Marechal Deodoro",
    "Avenida Getúlio Vargas",
    "Rua do Comércio",
    "Avenida Presidente Kennedy",
    "Rua dos Pioneiros",
    "Estrada da Ribeira",
    "Rua Santos Dumont",
]
DISTRICTS = [
    "Centro",
    "Distrito Industrial",
    "Jardim América",
    "Vila Nova",
    "Boqueirão",
    "Água Verde",
    "São Cristóvão",
    "Parque Industrial",
    "Santa Felicidade",
    "Cidade Nova",
]
REG_STATUS = ["ativa"] * 8 + ["ativa — em análise de crédito", "suspensa"]
DEMO_NOTE = "Dados fictícios — empresa criada automaticamente para demonstração."
DOC_FILES = {
    DocumentCategory.CARTAO_CNPJ: "cartao-cnpj.pdf",
    DocumentCategory.CONTRATO_SOCIAL: "contrato-social.pdf",
    DocumentCategory.COMPROVANTE_ENDERECO: "comprovante-endereco.pdf",
    DocumentCategory.DOCUMENTO_SOCIOS: "rg-cpf-socio.pdf",
    DocumentCategory.CADASTRO_CREDITO: "ficha-cadastral.pdf",
    DocumentCategory.CONTRATO_COMERCIAL: "contrato-comercial-assinado.pdf",
}

STATIONS = [
    ("D01", "Posto Avenida", "Curitiba", "PR"),
    ("D02", "Posto Rodovia Norte", "Ponta Grossa", "PR"),
    ("D03", "Posto Portal Sul", "São José dos Pinhais", "PR"),
    ("D04", "Posto Trevo", "Joinville", "SC"),
    ("D05", "Posto Litoral", "Itajaí", "SC"),
    ("D06", "Posto Serra", "Lages", "SC"),
    ("D07", "Posto Bandeirantes", "Campinas", "SP"),
    ("D08", "Posto Anhanguera", "Ribeirão Preto", "SP"),
]
LEAD_NOTES = [
    "Frota de {n} caminhões, abastece toda semana.",
    "Motorista disse que a empresa paga à vista hoje e quer prazo.",
    "Pediu condição para faturamento quinzenal.",
    "Abastece aqui há meses, nunca teve cadastro.",
    "Responsável pela frota passa às sextas à tarde.",
    "",
    "",
]
DEAL_NOTES = [
    "Liguei e falei com o responsável pela frota; pediu proposta por e-mail.",
    "Enviei proposta com prazo de 28 dias.",
    "Aguardando documentação do contrato social.",
    "Cliente pediu para retornar na próxima semana.",
    "Análise de crédito aprovada.",
    "Visita agendada no posto com o gestor da frota.",
]
LOST_NOTES = {
    "Já tem cadastro": "Já é cliente ativo no ERP.",
    "Empresa desistiu": "Fechou com concorrente por preço.",
}

# PDF mínimo válido (uma página em branco), usado como "documento" de exemplo.
DEMO_PDF = (
    b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
    b"2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
    b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n"
    b"trailer<</Root 1 0 R>>\n%%EOF\n"
)


@dataclass
class DemoSummary:
    organization_id: uuid.UUID
    stations: int = 0
    users: int = 0
    companies: int = 0
    leads: int = 0
    deals_by_stage: dict[str, int] = field(default_factory=dict)
    documents: int = 0
    company_documents: int = 0
    admin_email: str = f"admin@{DEMO_DOMAIN}"


def _cnpj(rng: random.Random, alphanumeric: bool = False) -> str:
    alphabet = string.digits + string.ascii_uppercase if alphanumeric else string.digits
    base = "".join(rng.choice(alphabet) for _ in range(8)) + "0001"
    d1 = _dv(base, _W1)
    d2 = _dv(base + str(d1), _W2)
    return f"{base}{d1}{d2}"


def _slug(text: str) -> str:
    table = str.maketrans("áàâãéêíóôõúç", "aaaaeeiooouc")
    return "".join(c for c in text.lower().translate(table) if c.isalnum())


def reset_demo(db: Session, storage: FileStorage | None = None) -> bool:
    """Apaga a organização de demonstração e tudo o que pertence a ela."""
    org = db.scalar(select(Organization).where(Organization.slug == DEMO_SLUG))
    if org is None:
        return False
    oid = org.id
    if storage is not None:
        keys = list(
            db.scalars(select(LeadDocument.storage_key).where(LeadDocument.organization_id == oid))
        ) + list(
            db.scalars(
                select(CompanyDocumentVersion.storage_key).where(
                    CompanyDocumentVersion.organization_id == oid
                )
            )
        )
        for key in keys:
            storage.delete(key)
    for model in (
        CompanyDocumentVersion,
        CompanyDocument,
        DealEvent,
        Deal,
        LeadDocument,
        Lead,
        Company,
        PipelineStage,
        Pipeline,
        User,
        Station,
    ):
        db.execute(delete(model).where(model.organization_id == oid))
    db.execute(delete(Organization).where(Organization.id == oid))
    db.commit()
    return True


CONTRATO = (LeadDocumentCategory.CONTRATO_SOCIAL, "contrato-social.pdf")
CRLV_1 = (LeadDocumentCategory.CRLV, "crlv-cavalo-1.pdf")
CRLV_2 = (LeadDocumentCategory.CRLV, "crlv-cavalo-2.pdf")


def _form_fields(
    rng: random.Random,
    creator: User,
    team: list[User],
    supervisors: set[Role],
    phone: str | None,
) -> dict:
    """Campos do formulário "Nova indicação de cliente" para uma captação fictícia."""
    qualified = rng.random() < 0.72
    if qualified:
        interest = rng.choices(list(InterestLevel), weights=[1, 3, 3])[0]
    else:
        interest = rng.choices(list(InterestLevel), weights=[5, 2, 1])[0]
    # Às vezes o supervisor registra em nome do frentista que trouxe o cliente.
    referrer = creator
    attendants = [u for u in team if u.role == Role.FRENTISTA]
    if creator.role in supervisors and attendants and rng.random() < 0.35:
        referrer = rng.choice(attendants)
    secondary = None
    if phone and rng.random() < 0.3:
        secondary = f"{phone[:5]} 3{rng.randint(100, 999)}-{rng.randint(1000, 9999)}"
    return {
        "qualification": (
            LeadQualification.QUALIFIED if qualified else LeadQualification.NOT_QUALIFIED
        ),
        "interest_level": interest,
        "frequent_highway": rng.random() < (0.85 if qualified else 0.45),
        "secondary_phone": secondary,
        "referred_by_id": referrer.id,
    }


def seed_demo(
    db: Session,
    *,
    password: str,
    reset: bool = False,
    storage: FileStorage | None = None,
    stations: int = len(STATIONS),
    leads: int = 240,
    days: int = 210,
    existing_companies: int = 60,
    seed: int = 42,
    now: datetime | None = None,
) -> DemoSummary:
    if get_settings().environment == "production":
        raise BusinessRuleError("Dados de demonstração não podem ser criados em produção.")
    if db.scalar(select(Organization).where(Organization.slug == DEMO_SLUG)):
        if not reset:
            raise ConflictError("A organização de demonstração já existe. Use --reset.")
        reset_demo(db, storage)

    rng = random.Random(seed)
    now = now or datetime.now(UTC)
    pwd_hash = hash_password(password)
    used_names: set[str] = set()

    def person() -> str:
        while True:
            name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
            if name not in used_names:
                used_names.add(name)
                return name

    def user(role: Role, station: Station | None = None, name: str | None = None) -> User:
        full = name or person()
        local = _slug(full.split()[0]) + "." + _slug(full.split()[-1])
        u = User(
            organization_id=org.id,
            email=f"{local}@{DEMO_DOMAIN}",
            full_name=full,
            password_hash=pwd_hash,
            role=role,
            station_id=station.id if station else None,
        )
        db.add(u)
        summary.users += 1
        return u

    org, admin = provision_organization(
        db,
        name=DEMO_NAME,
        slug=DEMO_SLUG,
        admin_email=f"admin@{DEMO_DOMAIN}",
        admin_name="Administrador Demo",
        admin_password=password,
    )
    summary = DemoSummary(organization_id=org.id, users=1)

    # ---------- Comercial ----------
    manager = user(Role.GERENTE_COMERCIAL, name="Helena Comercial")
    sellers = [user(Role.VENDEDOR) for _ in range(3)]

    # ---------- Postos e equipes ----------
    station_rows: list[Station] = []
    staff: dict[uuid.UUID, list[User]] = {}
    for code, name, city, uf in STATIONS[:stations]:
        st = Station(organization_id=org.id, code=code, name=name, city=city, state=uf)
        db.add(st)
        db.flush()
        station_rows.append(st)
        team = [user(Role.GERENTE_POSTO, st), user(Role.CHEFE_PISTA, st)]
        if rng.random() < 0.6:
            team.append(user(Role.CHEFE_ESCRITORIO, st))
        team += [user(Role.FRENTISTA, st) for _ in range(rng.randint(2, 4))]
        staff[st.id] = team
    summary.stations = len(station_rows)
    db.flush()

    pipeline = db.scalar(
        select(Pipeline).where(Pipeline.organization_id == org.id, Pipeline.is_default.is_(True))
    )
    stage = {
        s.name: s
        for s in db.scalars(select(PipelineStage).where(PipelineStage.pipeline_id == pipeline.id))
    }

    # Alguns postos captam bem mais que outros (para o ranking ter graça).
    station_weight = [rng.choice([1, 2, 3, 5]) for _ in station_rows]

    # ---------- Empresas que o comercial já tinha antes das captações ----------
    companies: list[Company] = []
    used_cnpjs: set[str] = set()

    def new_company(created_at: datetime) -> Company:
        while True:
            cnpj = _cnpj(rng, alphanumeric=rng.random() < 0.1)
            if cnpj not in used_cnpjs:
                used_cnpjs.add(cnpj)
                break
        core = rng.choice(COMPANY_CORE)
        kind = rng.choice(COMPANY_KIND)
        city, uf = rng.choice([(s.city, s.state) for s in station_rows])
        contact = person()
        ddd = rng.choice([41, 42, 47, 49, 19, 16])
        c = Company(
            organization_id=org.id,
            cnpj=cnpj,
            legal_name=f"{kind} {core} {rng.choice(COMPANY_SUFFIX)}",
            trade_name=f"{core} {kind.split()[0]}" if rng.random() < 0.7 else None,
            registration_status=rng.choice(REG_STATUS),
            contact_name=contact,
            email=f"{_slug(contact.split()[0])}@{_slug(core)}{rng.randint(1, 99)}.example.com",
            phone=f"({ddd}) 9{rng.randint(1000, 9999)}-{rng.randint(1000, 9999)}",
            zip_code=f"{rng.randint(10000, 99999)}{rng.randint(0, 999):03d}",
            street=rng.choice(STREETS),
            number=str(rng.randint(10, 4800)),
            complement=rng.choice([None, None, "Galpão 2", "Sala 104", "Bloco B"]),
            district=rng.choice(DISTRICTS),
            city=city,
            state=uf,
            notes=DEMO_NOTE,
            created_at=created_at,
            updated_at=created_at,
        )
        db.add(c)
        companies.append(c)
        return c

    for _ in range(existing_companies):
        new_company(now - timedelta(days=rng.randint(days, days + 400)))
    db.flush()

    # ---------- Captações, cards e histórico ----------
    def at_business_hours(t: datetime) -> datetime:
        return t.replace(hour=rng.randint(7, 19), minute=rng.randint(0, 59), second=0)

    events: list[DealEvent] = []

    def event(deal: Deal, when: datetime, actor: User | None, type_: DealEventType, **kw):
        events.append(
            DealEvent(
                organization_id=org.id,
                deal_id=deal.id,
                actor_id=actor.id if actor else None,
                type=type_,
                created_at=when,
                **kw,
            )
        )

    created_leads: list[tuple[Lead, Deal]] = []
    # Gerador próprio para os campos do formulário de indicação (v0.3): assim o restante da
    # demonstração (empresas, datas, cards) continua idêntico ao das versões anteriores.
    form_rng = random.Random(seed + 1)
    supervisors = {Role.GERENTE_POSTO, Role.CHEFE_ESCRITORIO, Role.CHEFE_PISTA}
    # Algumas captações das últimas horas, para a caixa de entrada ter cards esperando.
    fresh = max(1, leads // 30)
    lead_times = sorted(
        [
            at_business_hours(now - timedelta(days=rng.random() ** 1.15 * days))
            for _ in range(leads - fresh)
        ]
        + [now - timedelta(hours=rng.uniform(0.3, 20)) for _ in range(fresh)]
    )
    for created in lead_times:
        created = min(created, now - timedelta(minutes=5))
        st_idx = rng.choices(range(len(station_rows)), weights=station_weight)[0]
        st = station_rows[st_idx]
        creator = rng.choice(staff[st.id])
        existing = companies and rng.random() < 0.22
        company = rng.choice(companies) if existing else new_company(created)
        db.flush()

        lead = Lead(
            organization_id=org.id,
            station_id=st.id,
            created_by_id=creator.id,
            company_id=company.id,
            outcome=LeadOutcome.EXISTING_COMPANY if existing else LeadOutcome.NEW_COMPANY,
            source="plataforma",
            cnpj=company.cnpj,
            legal_name=company.legal_name,
            trade_name=company.trade_name,
            contact_name=company.contact_name,
            phone=company.phone,
            notes=(rng.choice(LEAD_NOTES).format(n=rng.randint(3, 40)) or None),
            created_at=created,
            updated_at=created,
            **_form_fields(form_rng, creator, staff[st.id], supervisors, company.phone),
        )
        db.add(lead)
        db.flush()
        deal = Deal(
            organization_id=org.id,
            pipeline_id=pipeline.id,
            stage_id=stage["Novas captações"].id,
            lead_id=lead.id,
            company_id=company.id,
            stage_entered_at=created,
            created_at=created,
            updated_at=created,
        )
        db.add(deal)
        db.flush()
        event(deal, created, creator, DealEventType.CREATED, to_stage="Novas captações")
        created_leads.append((lead, deal))
        summary.leads += 1

        if storage is not None and rng.random() < 0.35:
            # Documentação do formulário: completa (contrato + 2 CRLVs) ou parcial.
            files = rng.choice(
                [
                    [CONTRATO, CRLV_1, CRLV_2],
                    [CONTRATO],
                    [CRLV_1],
                ]
            )
            for category, name in files:
                key = storage.save(org.id, DEMO_PDF, ".pdf")
                db.add(
                    LeadDocument(
                        organization_id=org.id,
                        lead_id=lead.id,
                        uploaded_by_id=creator.id,
                        category=category,
                        original_name=name,
                        content_type="application/pdf",
                        size_bytes=len(DEMO_PDF),
                        storage_key=key,
                        created_at=created,
                    )
                )
                summary.documents += 1

        # --- caminho do card no comercial, limitado a "agora" ---
        t = created
        age_days = (now - created).total_seconds() / 86400

        def step(hours_min: float, hours_max: float) -> datetime | None:
            nonlocal t
            nxt = t + timedelta(hours=rng.uniform(hours_min, hours_max))
            if nxt >= now:
                return None
            t = nxt
            return t

        def move(to: str, actor: User, note: str | None = None, deal: Deal = deal) -> bool:
            when = step(2, 72)
            if when is None:
                return False
            prev = next(n for n, s in stage.items() if s.id == deal.stage_id)
            deal.stage_id = stage[to].id
            deal.stage_entered_at = when
            deal.updated_at = when
            if stage[to].category.value != "aberta":
                deal.closed_at = when
            event(deal, when, actor, DealEventType.MOVED, from_stage=prev, to_stage=to, note=note)
            return True

        # Captações de hoje/ontem muitas vezes ainda esperam alguém assumir.
        if age_days < 1.5 and rng.random() < 0.6:
            continue
        when = step(0.5, 30)
        if when is None:
            continue
        seller = rng.choice(sellers)
        assigner = seller if rng.random() < 0.7 else manager
        deal.assignee_id = seller.id
        event(deal, when, assigner, DealEventType.ASSIGNED, assignee_name=seller.full_name)

        if not move("Em análise", seller):
            continue
        if rng.random() < 0.5 and (nw := step(1, 48)):
            event(deal, nw, seller, DealEventType.NOTE, note=rng.choice(DEAL_NOTES))

        if existing and rng.random() < 0.7:
            move("Já tem cadastro", seller, LOST_NOTES["Já tem cadastro"])
            continue
        if age_days < 4 or not move("Em negociação", seller):
            continue
        if rng.random() < 0.6 and (nw := step(4, 96)):
            event(deal, nw, seller, DealEventType.NOTE, note=rng.choice(DEAL_NOTES))
        if age_days < 10:
            continue
        roll = rng.random()
        if roll < 0.5:
            move("Convertida", seller, "Cadastro aprovado e primeiro faturamento liberado.")
        elif roll < 0.8:
            move("Empresa desistiu", seller, LOST_NOTES["Empresa desistiu"])

    db.add_all(events)

    # ---------- Documentos das empresas (com histórico de versões) ----------
    if storage is not None:
        uploaders = [manager, *sellers]
        for company in companies:
            if rng.random() > 0.45:
                continue
            cats = rng.sample(list(DOC_FILES), k=rng.randint(1, 4))
            base_time = max(company.created_at, now - timedelta(days=days))
            for cat in cats:
                author = rng.choice(uploaders)
                doc = CompanyDocument(
                    organization_id=org.id,
                    company_id=company.id,
                    category=cat,
                    title=CATEGORY_LABELS[cat],
                    created_by_id=author.id,
                    created_at=base_time,
                    updated_at=base_time,
                )
                db.add(doc)
                db.flush()
                versions = 2 if rng.random() < 0.25 else 1
                for v in range(1, versions + 1):
                    when = base_time + timedelta(days=(v - 1) * rng.randint(5, 40))
                    when = min(when, now - timedelta(hours=1))
                    key = storage.save(org.id, DEMO_PDF, ".pdf")
                    db.add(
                        CompanyDocumentVersion(
                            organization_id=org.id,
                            document_id=doc.id,
                            version=v,
                            original_name=DOC_FILES[cat],
                            content_type="application/pdf",
                            size_bytes=len(DEMO_PDF),
                            storage_key=key,
                            uploaded_by_id=rng.choice(uploaders).id,
                            note=None if v == 1 else "Versão atualizada (fictícia)",
                            created_at=when,
                        )
                    )
                    doc.updated_at = when
                    summary.company_documents += 1

    db.commit()

    counts: dict[str, int] = {}
    for _, deal in created_leads:
        name = next(n for n, s in stage.items() if s.id == deal.stage_id)
        counts[name] = counts.get(name, 0) + 1
    summary.deals_by_stage = counts
    summary.companies = len(companies)
    return summary
