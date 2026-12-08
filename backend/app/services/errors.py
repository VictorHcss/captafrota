class DomainError(Exception):
    """Erro de regra de negócio. A camada de API traduz para HTTP."""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class NotFoundError(DomainError):
    pass


class ConflictError(DomainError):
    pass


class BusinessRuleError(DomainError):
    pass


class AuthenticationError(DomainError):
    pass
