from fastapi import APIRouter, Response, status
from pydantic import BaseModel, Field

from app.api.deps import CurrentUser, DbSession
from app.models import Organization
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.user import UserRead
from app.services.auth import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


class OrganizationBrief(BaseModel):
    name: str
    slug: str


class MeRead(UserRead):
    organization: OrganizationBrief


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: DbSession) -> TokenResponse:
    token = AuthService(db).login(data.email, data.password)
    return TokenResponse(access_token=token)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(data: PasswordChange, user: CurrentUser, db: DbSession) -> Response:
    """Qualquer usuário logado troca a própria senha (tela "Minha conta")."""
    AuthService(db).change_password(user, data.current_password, data.new_password)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=MeRead)
def me(user: CurrentUser, db: DbSession) -> MeRead:
    org = db.get(Organization, user.organization_id)
    assert org is not None
    return MeRead(
        **UserRead.model_validate(user).model_dump(),
        organization=OrganizationBrief(name=org.name, slug=org.slug),
    )
