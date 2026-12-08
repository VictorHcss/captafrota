import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import STATION_ROLES, STATION_TEAM_ROLES, Role
from app.core.security import hash_password
from app.models import User
from app.repositories.station import StationRepository
from app.repositories.user import UserRepository
from app.schemas.user import UserCreate, UserUpdate
from app.services.errors import BusinessRuleError, ConflictError, NotFoundError


class UserService:
    """Gestão de usuários.

    - Administrador: gerencia todos os usuários da organização.
    - Gerente de posto: gerencia apenas a equipe do próprio posto (chefe de escritório,
      chefe de pista e frentista). Não cria gerentes nem perfis do comercial.
    """

    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)
        self.stations = StationRepository(db)

    @staticmethod
    def _is_station_manager(actor: User) -> bool:
        return actor.role == Role.GERENTE_POSTO

    # ---------- Consulta ----------

    def list(self, actor: User) -> list[User]:
        if self._is_station_manager(actor):
            return list(
                self.db.scalars(
                    select(User)
                    .where(
                        User.organization_id == actor.organization_id,
                        User.station_id == actor.station_id,
                    )
                    .order_by(User.full_name)
                )
            )
        return self.users.list(actor.organization_id)

    def get(self, actor: User, user_id: uuid.UUID) -> User:
        user = self.users.get(actor.organization_id, user_id)
        if user is None or (
            self._is_station_manager(actor) and user.station_id != actor.station_id
        ):
            raise NotFoundError("Usuário não encontrado.")
        return user

    # ---------- Cadastro ----------

    def create(self, actor: User, data: UserCreate) -> User:
        role, station_id = data.role, data.station_id
        if self._is_station_manager(actor):
            if role not in STATION_TEAM_ROLES:
                raise BusinessRuleError(
                    "Gerentes de posto cadastram apenas chefe de escritório, "
                    "chefe de pista e frentista."
                )
            station_id = actor.station_id  # sempre no próprio posto

        email = data.email.lower()
        if self.users.get_by_email(email) is not None:
            raise ConflictError("Já existe um usuário com este e-mail.")
        self._check_station_rule(actor.organization_id, role, station_id, new_link=True)

        user = self.users.add(
            User(
                organization_id=actor.organization_id,
                email=email,
                full_name=data.full_name.strip(),
                password_hash=hash_password(data.password),
                role=role,
                station_id=station_id,
            )
        )
        self.db.commit()
        return user

    def update(self, actor: User, user_id: uuid.UUID, data: UserUpdate) -> User:
        user = self.get(actor, user_id)
        fields = set(data.model_fields_set)
        is_self = user.id == actor.id

        if is_self:
            # Ninguém se tranca fora do sistema nem se promove.
            if "is_active" in fields and data.is_active is False:
                raise BusinessRuleError("Você não pode desativar o próprio usuário.")
            if "role" in fields and data.role != actor.role:
                raise BusinessRuleError("Você não pode alterar o próprio perfil.")
            if "station_id" in fields and data.station_id != actor.station_id:
                raise BusinessRuleError("Você não pode alterar o próprio posto.")

        if self._is_station_manager(actor) and not is_self:
            if user.role not in STATION_TEAM_ROLES:
                raise BusinessRuleError("Você só pode alterar a equipe do seu posto.")
            if "role" in fields and data.role not in STATION_TEAM_ROLES:
                raise BusinessRuleError(
                    "Perfis permitidos: chefe de escritório, chefe de pista e frentista."
                )
            # O posto da equipe é sempre o do gerente.
            fields.discard("station_id")

        role = data.role if "role" in fields and data.role is not None else user.role
        station_id = data.station_id if "station_id" in fields else user.station_id
        if role not in STATION_ROLES and "role" in fields and "station_id" not in fields:
            # Mudou para perfil sem posto: desvincula automaticamente.
            station_id = None
        station_changed = station_id != user.station_id
        self._check_station_rule(actor.organization_id, role, station_id, new_link=station_changed)

        if "full_name" in fields and data.full_name is not None:
            user.full_name = data.full_name.strip()
        if "is_active" in fields and data.is_active is not None:
            user.is_active = data.is_active
        if "password" in fields and data.password is not None:
            user.password_hash = hash_password(data.password)
        user.role = role
        user.station_id = station_id

        self.db.commit()
        return user

    def _check_station_rule(
        self,
        organization_id: uuid.UUID,
        role: Role,
        station_id: uuid.UUID | None,
        *,
        new_link: bool,
    ) -> None:
        if role in STATION_ROLES:
            if station_id is None:
                raise BusinessRuleError("Este perfil precisa estar vinculado a um posto.")
            station = self.stations.get(organization_id, station_id)
            if station is None:
                raise BusinessRuleError("Posto não encontrado nesta organização.")
            if new_link and not station.is_active:
                raise BusinessRuleError("Não é possível vincular usuário a um posto inativo.")
        elif station_id is not None:
            raise BusinessRuleError("Este perfil não deve estar vinculado a um posto.")
