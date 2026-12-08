import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.cnpj import normalize_cnpj
from app.core.permissions import COMMERCIAL_ROLES, Role
from app.models import (
    DEFAULT_STAGES,
    Company,
    Deal,
    DealEvent,
    DealEventType,
    Lead,
    Pipeline,
    PipelineStage,
    StageCategory,
    User,
)
from app.repositories.company import escape_like
from app.schemas.lead import DealStatus
from app.schemas.pipeline import StageCreate, StageUpdate
from app.services.errors import BusinessRuleError, ConflictError, NotFoundError

BOARD_CARDS_PER_STAGE = 100


# ======================================================================
# Funis e etapas (configuração feita pelo administrador da organização)
# ======================================================================


class PipelineService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def ensure_default(self, organization_id: uuid.UUID) -> Pipeline:
        """Garante o funil padrão da organização (criado no provisionamento do cliente)."""
        pipeline = self.db.scalar(
            select(Pipeline).where(
                Pipeline.organization_id == organization_id, Pipeline.is_default.is_(True)
            )
        )
        if pipeline is not None:
            return pipeline
        pipeline = Pipeline(organization_id=organization_id, name="Comercial", is_default=True)
        self.db.add(pipeline)
        self.db.flush()
        for position, (name, color, category, is_entry) in enumerate(DEFAULT_STAGES):
            self.db.add(
                PipelineStage(
                    organization_id=organization_id,
                    pipeline_id=pipeline.id,
                    name=name,
                    color=color,
                    category=category,
                    is_entry=is_entry,
                    position=position,
                )
            )
        self.db.flush()
        return pipeline

    def get_default(self, organization_id: uuid.UUID) -> Pipeline:
        pipeline = self.ensure_default(organization_id)
        self.db.commit()
        return self._load(organization_id, pipeline.id)

    def list_pipelines(self, organization_id: uuid.UUID) -> list[Pipeline]:
        self.ensure_default(organization_id)
        self.db.commit()
        return list(
            self.db.scalars(
                select(Pipeline)
                .where(Pipeline.organization_id == organization_id)
                .options(selectinload(Pipeline.stages))
                .order_by(Pipeline.is_default.desc(), Pipeline.name)
            )
        )

    def _load(self, organization_id: uuid.UUID, pipeline_id: uuid.UUID) -> Pipeline:
        pipeline = self.db.scalar(
            select(Pipeline)
            .where(Pipeline.id == pipeline_id, Pipeline.organization_id == organization_id)
            .options(selectinload(Pipeline.stages))
            .execution_options(populate_existing=True)
        )
        if pipeline is None:
            raise NotFoundError("Funil não encontrado.")
        return pipeline

    def _stage(self, organization_id: uuid.UUID, stage_id: uuid.UUID) -> PipelineStage:
        stage = self.db.scalar(
            select(PipelineStage).where(
                PipelineStage.id == stage_id, PipelineStage.organization_id == organization_id
            )
        )
        if stage is None:
            raise NotFoundError("Etapa não encontrada.")
        return stage

    def _name_taken(self, pipeline_id: uuid.UUID, name: str, exclude: uuid.UUID | None) -> bool:
        stmt = select(PipelineStage.id).where(
            PipelineStage.pipeline_id == pipeline_id,
            func.lower(PipelineStage.name) == name.lower(),
        )
        if exclude:
            stmt = stmt.where(PipelineStage.id != exclude)
        return self.db.scalar(stmt) is not None

    def create_stage(
        self, organization_id: uuid.UUID, pipeline_id: uuid.UUID, data: StageCreate
    ) -> Pipeline:
        pipeline = self._load(organization_id, pipeline_id)
        name = data.name.strip()
        if self._name_taken(pipeline.id, name, None):
            raise ConflictError("Já existe uma etapa com este nome.")
        last = max((s.position for s in pipeline.stages), default=-1)
        self.db.add(
            PipelineStage(
                organization_id=organization_id,
                pipeline_id=pipeline.id,
                name=name,
                color=data.color.lower(),
                category=data.category,
                position=last + 1,
            )
        )
        self.db.commit()
        return self._load(organization_id, pipeline.id)

    def update_stage(
        self, organization_id: uuid.UUID, stage_id: uuid.UUID, data: StageUpdate
    ) -> Pipeline:
        stage = self._stage(organization_id, stage_id)
        fields = data.model_fields_set

        if "name" in fields and data.name:
            name = data.name.strip()
            if self._name_taken(stage.pipeline_id, name, stage.id):
                raise ConflictError("Já existe uma etapa com este nome.")
            stage.name = name
        if "color" in fields and data.color:
            stage.color = data.color.lower()

        new_category = data.category if "category" in fields and data.category else stage.category
        if stage.is_entry and new_category != StageCategory.OPEN:
            raise BusinessRuleError("A etapa de entrada precisa ser do tipo 'em andamento'.")

        if "is_entry" in fields:
            if data.is_entry is False:
                raise BusinessRuleError(
                    "Para trocar a etapa de entrada, marque outra etapa como entrada."
                )
            if data.is_entry:
                if new_category != StageCategory.OPEN:
                    raise BusinessRuleError(
                        "A etapa de entrada precisa ser do tipo 'em andamento'."
                    )
                for other in self.db.scalars(
                    select(PipelineStage).where(PipelineStage.pipeline_id == stage.pipeline_id)
                ):
                    other.is_entry = other.id == stage.id

        if new_category != stage.category:
            stage.category = new_category
            # Cards já na etapa passam a contar como fechados (ganha/perdida) ou abertos.
            now = datetime.now(UTC)
            for deal in self.db.scalars(select(Deal).where(Deal.stage_id == stage.id)):
                if new_category == StageCategory.OPEN:
                    deal.closed_at = None
                elif deal.closed_at is None:
                    deal.closed_at = now

        self.db.commit()
        return self._load(organization_id, stage.pipeline_id)

    def reorder(
        self, organization_id: uuid.UUID, pipeline_id: uuid.UUID, stage_ids: list[uuid.UUID]
    ) -> Pipeline:
        pipeline = self._load(organization_id, pipeline_id)
        current = {s.id: s for s in pipeline.stages}
        if set(stage_ids) != set(current) or len(stage_ids) != len(current):
            raise BusinessRuleError("Envie todas as etapas do funil, cada uma uma vez.")
        for position, sid in enumerate(stage_ids):
            current[sid].position = position
        self.db.commit()
        return self._load(organization_id, pipeline.id)

    def delete_stage(self, organization_id: uuid.UUID, stage_id: uuid.UUID) -> Pipeline:
        stage = self._stage(organization_id, stage_id)
        if stage.is_entry:
            raise BusinessRuleError("A etapa de entrada não pode ser excluída.")
        in_use = self.db.scalar(select(func.count()).where(Deal.stage_id == stage.id)) or 0
        if in_use:
            raise ConflictError(
                f"A etapa tem {in_use} card(s). Mova-os para outra etapa antes de excluir."
            )
        pipeline_id = stage.pipeline_id
        self.db.delete(stage)
        self.db.flush()
        remaining = self.db.scalars(
            select(PipelineStage)
            .where(PipelineStage.pipeline_id == pipeline_id)
            .order_by(PipelineStage.position)
        )
        for position, s in enumerate(remaining):
            s.position = position
        self.db.commit()
        return self._load(organization_id, pipeline_id)


# ======================================================================
# Cards (negociações)
# ======================================================================


def _card_options():
    return (
        selectinload(Deal.company),
        selectinload(Deal.assignee),
        selectinload(Deal.lead).selectinload(Lead.station),
        selectinload(Deal.lead).selectinload(Lead.created_by),
        selectinload(Deal.lead).selectinload(Lead.referred_by),
    )


class DealService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.pipelines = PipelineService(db)

    # ----- criação automática a partir da captação -----

    def create_for_lead(self, lead: Lead, actor: User) -> Deal:
        """Toda captação entra na etapa de entrada do funil padrão (caixa de entrada)."""
        pipeline = self.pipelines.ensure_default(lead.organization_id)
        entry = self.db.scalar(
            select(PipelineStage).where(
                PipelineStage.pipeline_id == pipeline.id, PipelineStage.is_entry.is_(True)
            )
        )
        if entry is None:
            raise BusinessRuleError("O funil não tem etapa de entrada configurada.")
        deal = Deal(
            organization_id=lead.organization_id,
            pipeline_id=pipeline.id,
            stage_id=entry.id,
            lead_id=lead.id,
            company_id=lead.company_id,
        )
        self.db.add(deal)
        self.db.flush()
        self._event(deal, actor, DealEventType.CREATED, to_stage=entry.name)
        return deal

    # ----- quadro -----

    def board(
        self,
        actor: User,
        pipeline_id: uuid.UUID | None,
        *,
        assignee: str | None = None,
        station_id: uuid.UUID | None = None,
        query: str | None = None,
    ) -> tuple[Pipeline, list[tuple[PipelineStage, int, list[Deal]]]]:
        org = actor.organization_id
        pipeline = (
            self.pipelines._load(org, pipeline_id)
            if pipeline_id
            else self.pipelines.get_default(org)
        )

        filters = [Deal.organization_id == org, Deal.pipeline_id == pipeline.id]
        if assignee == "me":
            filters.append(Deal.assignee_id == actor.id)
        elif assignee == "none":
            filters.append(Deal.assignee_id.is_(None))
        elif assignee:
            try:
                filters.append(Deal.assignee_id == uuid.UUID(assignee))
            except ValueError as exc:
                raise BusinessRuleError("Filtro de responsável inválido.") from exc
        if station_id:
            filters.append(Deal.lead.has(Lead.station_id == station_id))
        if query and query.strip():
            q = query.strip()
            like = f"%{escape_like(q)}%"
            conds = [
                Company.legal_name.ilike(like, escape="\\"),
                Company.trade_name.ilike(like, escape="\\"),
            ]
            cnpj_part = normalize_cnpj(q)
            if cnpj_part:
                conds.append(Company.cnpj.like(f"%{escape_like(cnpj_part)}%", escape="\\"))
            filters.append(Deal.company.has(or_(*conds)))

        counts = dict(
            self.db.execute(
                select(Deal.stage_id, func.count()).where(*filters).group_by(Deal.stage_id)
            ).all()
        )
        columns = []
        for stage in pipeline.stages:
            cards = list(
                self.db.scalars(
                    select(Deal)
                    .where(*filters, Deal.stage_id == stage.id)
                    .options(*_card_options())
                    .order_by(Deal.stage_entered_at.desc(), Deal.id)
                    .limit(BOARD_CARDS_PER_STAGE)
                )
            )
            columns.append((stage, counts.get(stage.id, 0), cards))
        return pipeline, columns

    # ----- detalhe -----

    def get(self, actor: User, deal_id: uuid.UUID) -> Deal:
        deal = self.db.scalar(
            select(Deal)
            .where(Deal.id == deal_id, Deal.organization_id == actor.organization_id)
            .options(
                *_card_options(),
                selectinload(Deal.stage),
                selectinload(Deal.lead).selectinload(Lead.documents),
                selectinload(Deal.events).selectinload(DealEvent.actor),
            )
            .execution_options(populate_existing=True)
        )
        if deal is None:
            raise NotFoundError("Card não encontrado.")
        return deal

    def company_leads_count(self, company_id: uuid.UUID) -> int:
        return self.db.scalar(select(func.count()).where(Lead.company_id == company_id)) or 0

    def status_for_lead(self, organization_id: uuid.UUID, lead_id: uuid.UUID) -> DealStatus | None:
        deal = self.db.scalar(
            select(Deal)
            .where(Deal.lead_id == lead_id, Deal.organization_id == organization_id)
            .options(selectinload(Deal.stage), selectinload(Deal.assignee))
        )
        if deal is None:
            return None
        return DealStatus(
            deal_id=deal.id,
            stage_name=deal.stage.name,
            stage_color=deal.stage.color,
            stage_category=deal.stage.category.value,
            assignee_name=deal.assignee.full_name if deal.assignee else None,
        )

    # ----- ações -----

    def move(self, actor: User, deal_id: uuid.UUID, stage_id: uuid.UUID, note: str | None) -> Deal:
        deal = self.get(actor, deal_id)
        target = self.db.scalar(
            select(PipelineStage).where(
                PipelineStage.id == stage_id,
                PipelineStage.organization_id == actor.organization_id,
                PipelineStage.pipeline_id == deal.pipeline_id,
            )
        )
        if target is None:
            raise BusinessRuleError("Etapa inválida para este funil.")
        if target.id == deal.stage_id:
            return deal

        previous = deal.stage
        now = datetime.now(UTC)
        deal.stage_id = target.id
        deal.stage_entered_at = now
        if target.category == StageCategory.OPEN:
            deal.closed_at = None
        elif previous.category == StageCategory.OPEN or deal.closed_at is None:
            deal.closed_at = now
        # Quem move um card sem dono passa a ser o responsável (assumiu o atendimento).
        if deal.assignee_id is None and actor.role in COMMERCIAL_ROLES:
            deal.assignee_id = actor.id
            self._event(deal, actor, DealEventType.ASSIGNED, assignee_name=actor.full_name)
        self._event(
            deal,
            actor,
            DealEventType.MOVED,
            from_stage=previous.name,
            to_stage=target.name,
            note=(note or "").strip() or None,
        )
        self.db.commit()
        return self.get(actor, deal.id)

    def assign(self, actor: User, deal_id: uuid.UUID, assignee_id: uuid.UUID | None) -> Deal:
        deal = self.get(actor, deal_id)
        if actor.role == Role.VENDEDOR:
            # Vendedor só assume para si ou libera um card que é dele.
            if assignee_id not in (actor.id, None):
                raise BusinessRuleError("Vendedores só podem assumir cards para si.")
            if assignee_id is None and deal.assignee_id not in (actor.id, None):
                raise BusinessRuleError("Você só pode liberar cards que estão com você.")

        assignee: User | None = None
        if assignee_id is not None:
            assignee = self.db.scalar(
                select(User).where(
                    User.id == assignee_id, User.organization_id == actor.organization_id
                )
            )
            if assignee is None or not assignee.is_active:
                raise BusinessRuleError("Responsável não encontrado ou inativo.")
            if assignee.role not in COMMERCIAL_ROLES:
                raise BusinessRuleError("O responsável precisa ser da área comercial.")
        if deal.assignee_id == assignee_id:
            return deal

        deal.assignee_id = assignee_id
        self._event(
            deal,
            actor,
            DealEventType.ASSIGNED,
            assignee_name=assignee.full_name if assignee else None,
        )
        self.db.commit()
        return self.get(actor, deal.id)

    def add_note(self, actor: User, deal_id: uuid.UUID, text: str) -> Deal:
        deal = self.get(actor, deal_id)
        text = text.strip()
        if not text:
            raise BusinessRuleError("Escreva a observação.")
        self._event(deal, actor, DealEventType.NOTE, note=text)
        self.db.commit()
        return self.get(actor, deal.id)

    def assignable_users(self, actor: User) -> list[User]:
        return list(
            self.db.scalars(
                select(User)
                .where(
                    User.organization_id == actor.organization_id,
                    User.is_active.is_(True),
                    User.role.in_(list(COMMERCIAL_ROLES)),
                )
                .order_by(User.full_name)
            )
        )

    def _event(self, deal: Deal, actor: User, type_: DealEventType, **fields) -> None:
        # Horário da aplicação: o now() do banco é o mesmo para toda a transação e deixaria
        # eventos da mesma ação empatados. E o relógio do Windows pode repetir o mesmo valor
        # em chamadas seguidas, então cada evento fica ao menos 1 µs depois do anterior.
        when = datetime.now(UTC)
        last = getattr(self, "_last_event_at", None)
        if last is not None and when <= last:
            when = last + timedelta(microseconds=1)
        self._last_event_at = when
        self.db.add(
            DealEvent(
                organization_id=deal.organization_id,
                deal_id=deal.id,
                actor_id=actor.id,
                type=type_,
                created_at=when,
                **fields,
            )
        )
        self.db.flush()
