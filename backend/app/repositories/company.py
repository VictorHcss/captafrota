import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.cnpj import normalize_cnpj
from app.models import Company


def escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class CompanyRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get(self, organization_id: uuid.UUID, company_id: uuid.UUID) -> Company | None:
        return self.db.scalar(
            select(Company).where(
                Company.id == company_id, Company.organization_id == organization_id
            )
        )

    def get_by_cnpj(self, organization_id: uuid.UUID, cnpj: str) -> Company | None:
        return self.db.scalar(
            select(Company).where(Company.cnpj == cnpj, Company.organization_id == organization_id)
        )

    def search(
        self, organization_id: uuid.UUID, query: str | None, limit: int, offset: int
    ) -> tuple[list[Company], int]:
        stmt = select(Company).where(Company.organization_id == organization_id)
        if query and query.strip():
            q = query.strip()
            like = f"%{escape_like(q)}%"
            conditions = [
                Company.legal_name.ilike(like, escape="\\"),
                Company.trade_name.ilike(like, escape="\\"),
            ]
            cnpj_part = normalize_cnpj(q)
            if cnpj_part:
                conditions.append(Company.cnpj.like(f"%{escape_like(cnpj_part)}%", escape="\\"))
            stmt = stmt.where(or_(*conditions))

        total = self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
        items = self.db.scalars(stmt.order_by(Company.legal_name).limit(limit).offset(offset))
        return list(items), total

    def add(self, company: Company) -> Company:
        self.db.add(company)
        self.db.flush()
        return company
