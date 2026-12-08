from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password, verify_password
from app.models import User
from app.repositories.user import UserRepository
from app.services.errors import AuthenticationError, BusinessRuleError


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)

    def login(self, email: str, password: str) -> str:
        user = self.users.get_by_email(email)
        # Mensagem genérica para não revelar se o e-mail existe.
        if user is None or not user.is_active or not verify_password(password, user.password_hash):
            raise AuthenticationError("E-mail ou senha inválidos.")
        return create_access_token(user.id, user.organization_id)

    def change_password(self, user: User, current_password: str, new_password: str) -> None:
        """Troca da própria senha (qualquer perfil). Exige a senha atual.

        Pedir a senha atual impede que alguém com o computador destravado de outra
        pessoa troque a senha dela. Para quem esqueceu a senha, o gestor redefine
        (admin para todos; gerente de posto para a sua equipe).
        """
        if not verify_password(current_password, user.password_hash):
            # 422 (e não 401): a sessão continua válida, só a senha atual está errada.
            raise BusinessRuleError("A senha atual está incorreta.")
        if verify_password(new_password, user.password_hash):
            raise BusinessRuleError("A nova senha precisa ser diferente da atual.")
        user.password_hash = hash_password(new_password)
        self.db.commit()
