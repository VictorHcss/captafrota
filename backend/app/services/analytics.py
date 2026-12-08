"""Indicadores.

Volume esperado é pequeno (dezenas de postos, milhares de captações/mês), então as
agregações são feitas em Python sobre consultas simples — fácil de manter e de
testar igual em SQLite e PostgreSQL. Se o volume crescer, trocar por GROUP BY/
materialized views mantendo o mesmo contrato.
"""

import uuid
from collections import Counter, defaultdict
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.permissions import ANALYTICS_ROLES, STATION_SUPERVISOR_ROLES
from app.models import (
    Deal,
    DealEvent,
    DealEventType,
    Lead,
    LeadOutcome,
    PipelineStage,
    StageCategory,
    Station,
    User,
)
from app.schemas.analytics import (
    Analytics,
    CreatorRow,
    DayPoint,
    Funnel,
    LeadTotals,
    Period,
    SellerRow,
    StageCount,
    StationRow,
    Timing,
)
from app.services.errors import BusinessRuleError
from app.services.pipeline import PipelineService

TZ = ZoneInfo("America/Sao_Paulo")


def _aware(dt: datetime) -> datetime:
    # SQLite devolve datas sem fuso; o banco grava em UTC.
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _rate(won: int, lost: int) -> float | None:
    return round(won / (won + lost), 4) if (won + lost) else None


class AnalyticsService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def compute(
        self, actor: User, days: int, station_id: uuid.UUID | None, now: datetime | None = None
    ) -> Analytics:
        if actor.role in STATION_SUPERVISOR_ROLES:
            # Supervisores do posto: sempre o próprio posto, sem dados de vendedores.
            scope, station_id = "posto", actor.station_id
        elif actor.role in ANALYTICS_ROLES:
            scope = "organizacao"
        else:
            raise BusinessRuleError("Sem acesso aos indicadores.")

        org = actor.organization_id
        end = now or datetime.now(UTC)
        start = end - timedelta(days=days)
        prev_start = start - timedelta(days=days)

        base = [Lead.organization_id == org]
        if station_id:
            base.append(Lead.station_id == station_id)

        leads = list(
            self.db.scalars(
                select(Lead)
                .where(*base, Lead.created_at >= start, Lead.created_at <= end)
                .options(
                    selectinload(Lead.station),
                    selectinload(Lead.created_by),
                    selectinload(Lead.referred_by),
                    selectinload(Lead.deal).selectinload(Deal.stage),
                    selectinload(Lead.deal).selectinload(Deal.assignee),
                )
            )
        )
        previous_total = (
            self.db.scalar(
                select(func.count()).where(
                    *base, Lead.created_at >= prev_start, Lead.created_at < start
                )
            )
            or 0
        )

        deals = [lead.deal for lead in leads if lead.deal is not None]
        new_count = sum(1 for lead in leads if lead.outcome == LeadOutcome.NEW_COMPANY)

        return Analytics(
            scope=scope,
            station_id=station_id,
            period=Period(days=days, start=start, end=end),
            leads=LeadTotals(
                total=len(leads),
                new_company=new_count,
                existing_company=len(leads) - new_count,
                previous_total=previous_total,
            ),
            series=self._series(leads, start, end),
            by_station=self._by_station(org, leads, station_id),
            by_creator=self._by_creator(leads),
            funnel=self._funnel(org, deals),
            sellers=self._sellers(deals) if scope == "organizacao" else [],
            timing=self._timing(deals, end),
        )

    # ---------- partes ----------

    def _series(self, leads: list[Lead], start: datetime, end: datetime) -> list[DayPoint]:
        totals: Counter[date] = Counter()
        news: Counter[date] = Counter()
        for lead in leads:
            day = _aware(lead.created_at).astimezone(TZ).date()
            totals[day] += 1
            if lead.outcome == LeadOutcome.NEW_COMPANY:
                news[day] += 1
        first, last = start.astimezone(TZ).date(), end.astimezone(TZ).date()
        points, day = [], first
        while day <= last:
            points.append(DayPoint(date=day, total=totals[day], new_company=news[day]))
            day += timedelta(days=1)
        return points

    def _by_station(
        self, org: uuid.UUID, leads: list[Lead], only: uuid.UUID | None
    ) -> list[StationRow]:
        stmt = select(Station).where(Station.organization_id == org)
        if only:
            stmt = stmt.where(Station.id == only)
        rows = {
            s.id: StationRow(
                station_id=s.id, code=s.code, name=s.name, total=0, new_company=0, won=0
            )
            for s in self.db.scalars(stmt)
        }
        for lead in leads:
            row = rows.get(lead.station_id)
            if row is None:
                continue
            row.total += 1
            row.new_company += lead.outcome == LeadOutcome.NEW_COMPANY
            row.won += bool(lead.deal and lead.deal.stage.category == StageCategory.WON)
        # Postos sem captação no período também aparecem (para cobrar engajamento).
        return sorted(rows.values(), key=lambda r: (-r.total, r.code))

    def _by_creator(self, leads: list[Lead]) -> list[CreatorRow]:
        rows: dict[uuid.UUID, CreatorRow] = {}
        for lead in leads:
            # O crédito é do funcionário responsável pela indicação (pode não ser quem registrou).
            u = lead.referred_by or lead.created_by
            row = rows.setdefault(
                u.id,
                CreatorRow(
                    user_id=u.id,
                    name=u.full_name,
                    role=u.role.value,
                    station_code=lead.station.code,
                    total=0,
                    won=0,
                ),
            )
            row.total += 1
            row.won += bool(lead.deal and lead.deal.stage.category == StageCategory.WON)
        return sorted(rows.values(), key=lambda r: (-r.total, r.name))[:15]

    def _funnel(self, org: uuid.UUID, deals: list[Deal]) -> Funnel:
        pipeline = PipelineService(self.db).ensure_default(org)
        stages = list(
            self.db.scalars(
                select(PipelineStage)
                .where(PipelineStage.pipeline_id == pipeline.id)
                .order_by(PipelineStage.position)
            )
        )
        counts = Counter(d.stage_id for d in deals)
        by_cat = Counter(d.stage.category for d in deals)
        won, lost = by_cat[StageCategory.WON], by_cat[StageCategory.LOST]
        return Funnel(
            open=by_cat[StageCategory.OPEN],
            won=won,
            lost=lost,
            conversion_rate=_rate(won, lost),
            stages=[
                StageCount(
                    stage_id=s.id,
                    name=s.name,
                    color=s.color,
                    category=s.category.value,
                    count=counts[s.id],
                )
                for s in stages
            ],
        )

    def _sellers(self, deals: list[Deal]) -> list[SellerRow]:
        stats: dict[uuid.UUID, dict] = defaultdict(lambda: Counter())
        names: dict[uuid.UUID, str] = {}
        for d in deals:
            if d.assignee is None:
                continue
            names[d.assignee.id] = d.assignee.full_name
            c = stats[d.assignee.id]
            c["assigned"] += 1
            c[d.stage.category.value] += 1
        rows = [
            SellerRow(
                user_id=uid,
                name=names[uid],
                assigned=c["assigned"],
                open=c[StageCategory.OPEN.value],
                won=c[StageCategory.WON.value],
                lost=c[StageCategory.LOST.value],
                conversion_rate=_rate(c[StageCategory.WON.value], c[StageCategory.LOST.value]),
            )
            for uid, c in stats.items()
        ]
        return sorted(rows, key=lambda r: (-r.won, -r.assigned, r.name))

    def _timing(self, deals: list[Deal], now: datetime) -> Timing:
        if not deals:
            return Timing(
                avg_hours_to_first_action=None, avg_days_to_close=None, waiting_without_action=0
            )
        first_action = dict(
            self.db.execute(
                select(DealEvent.deal_id, func.min(DealEvent.created_at))
                .where(
                    DealEvent.deal_id.in_([d.id for d in deals]),
                    DealEvent.type != DealEventType.CREATED,
                )
                .group_by(DealEvent.deal_id)
            ).all()
        )
        waits, closes, waiting = [], [], 0
        for d in deals:
            created = _aware(d.created_at)
            acted = first_action.get(d.id)
            if acted is not None:
                waits.append((_aware(acted) - created).total_seconds() / 3600)
            elif d.stage.category == StageCategory.OPEN:
                waiting += 1
            if d.closed_at is not None:
                closes.append((_aware(d.closed_at) - created).total_seconds() / 86400)
        return Timing(
            avg_hours_to_first_action=round(sum(waits) / len(waits), 1) if waits else None,
            avg_days_to_close=round(sum(closes) / len(closes), 1) if closes else None,
            waiting_without_action=waiting,
        )
