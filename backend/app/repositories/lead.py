import uuid
from datetime import datetime

from sqlalchemy import ColumnElement, Select, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.cnpj import normalize_cnpj
from app.models import Deal, Lead, LeadDocument, LeadOutcome
from app.repositories.company import escape_like


def _with_refs(stmt: Select[tuple[Lead]]) -> Select[tuple[Lead]]:
    return stmt.options(
        selectinload(Lead.station),
        selectinload(Lead.created_by),
        selectinload(Lead.referred_by),
        selectinload(Lead.company),
        selectinload(Lead.deal).selectinload(Deal.stage),
        selectinload(Lead.deal).selectinload(Deal.assignee),
    )


class LeadRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get(
        self,
        organization_id: uuid.UUID,
        lead_id: uuid.UUID,
        visibility: list[ColumnElement[bool]],
        *,
        with_documents: bool = False,
    ) -> Lead | None:
        stmt = _with_refs(
            select(Lead).where(
                Lead.id == lead_id, Lead.organization_id == organization_id, *visibility
            )
        )
        if with_documents:
            stmt = stmt.options(selectinload(Lead.documents))
        return self.db.scalar(stmt)

    def search(
        self,
        organization_id: uuid.UUID,
        visibility: list[ColumnElement[bool]],
        *,
        outcome: LeadOutcome | None,
        station_id: uuid.UUID | None,
        company_id: uuid.UUID | None,
        query: str | None,
        limit: int,
        offset: int,
    ) -> tuple[list[Lead], int]:
        stmt = select(Lead).where(Lead.organization_id == organization_id, *visibility)
        if outcome is not None:
            stmt = stmt.where(Lead.outcome == outcome)
        if station_id is not None:
            stmt = stmt.where(Lead.station_id == station_id)
        if company_id is not None:
            stmt = stmt.where(Lead.company_id == company_id)
        if query and query.strip():
            q = query.strip()
            like = f"%{escape_like(q)}%"
            conditions = [
                Lead.legal_name.ilike(like, escape="\\"),
                Lead.trade_name.ilike(like, escape="\\"),
            ]
            cnpj_part = normalize_cnpj(q)
            if cnpj_part:
                conditions.append(Lead.cnpj.like(f"%{escape_like(cnpj_part)}%", escape="\\"))
            stmt = stmt.where(or_(*conditions))

        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = self.db.scalars(
            _with_refs(stmt).order_by(Lead.created_at.desc(), Lead.id).limit(limit).offset(offset)
        )
        return list(items), total

    def count_by_outcome(
        self,
        organization_id: uuid.UUID,
        visibility: list[ColumnElement[bool]],
        since: datetime,
    ) -> dict[LeadOutcome, int]:
        rows = self.db.execute(
            select(Lead.outcome, func.count())
            .where(Lead.organization_id == organization_id, Lead.created_at >= since, *visibility)
            .group_by(Lead.outcome)
        )
        return {outcome: count for outcome, count in rows}

    def count_documents(self, lead_id: uuid.UUID) -> int:
        return (
            self.db.scalar(
                select(func.count())
                .select_from(LeadDocument)
                .where(LeadDocument.lead_id == lead_id)
            )
            or 0
        )

    def get_document(self, lead_id: uuid.UUID, document_id: uuid.UUID) -> LeadDocument | None:
        return self.db.scalar(
            select(LeadDocument).where(
                LeadDocument.id == document_id, LeadDocument.lead_id == lead_id
            )
        )

    def add(self, obj: Lead | LeadDocument) -> None:
        self.db.add(obj)
        self.db.flush()
