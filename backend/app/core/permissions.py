from enum import StrEnum


class Role(StrEnum):
    """Perfis.

    Mantidos como enum na tabela de usuários para evitar complexidade prematura.
    Se surgir a necessidade de permissões configuráveis por organização, migrar
    para uma tabela `roles` com permissões granulares.
    """

    ADMIN = "admin"
    GERENTE_COMERCIAL = "gerente_comercial"
    VENDEDOR = "vendedor"
    GERENTE_POSTO = "gerente_posto"
    CHEFE_ESCRITORIO = "chefe_escritorio"
    CHEFE_PISTA = "chefe_pista"
    FRENTISTA = "frentista"


# Perfis vinculados a um posto (precisam de station_id).
STATION_ROLES = frozenset(
    {Role.GERENTE_POSTO, Role.CHEFE_ESCRITORIO, Role.CHEFE_PISTA, Role.FRENTISTA}
)

# Supervisores do posto: acompanham TODAS as captações e indicadores do próprio posto.
# Só o gerente de posto também gerencia pessoas (ver USER_MANAGER_ROLES).
STATION_SUPERVISOR_ROLES = frozenset({Role.GERENTE_POSTO, Role.CHEFE_ESCRITORIO, Role.CHEFE_PISTA})

# Equipe que o gerente de posto cadastra e gerencia (sempre no próprio posto).
STATION_TEAM_ROLES = frozenset({Role.CHEFE_ESCRITORIO, Role.CHEFE_PISTA, Role.FRENTISTA})

# Perfis que administram a organização (postos, usuários, funil).
MANAGEMENT_ROLES = frozenset({Role.ADMIN})

# Quem pode abrir a gestão de usuários (o gerente de posto vê só a própria equipe).
USER_MANAGER_ROLES = frozenset({Role.ADMIN, Role.GERENTE_POSTO})

# Perfis da área comercial.
COMMERCIAL_ROLES = frozenset({Role.ADMIN, Role.GERENTE_COMERCIAL, Role.VENDEDOR})

# Quem pode excluir empresas e arquivar/restaurar documentos (ações de gestão comercial).
COMPANY_MANAGER_ROLES = frozenset({Role.ADMIN, Role.GERENTE_COMERCIAL})

# Quem vê os indicadores gerais (fase 8).
ANALYTICS_ROLES = frozenset({Role.ADMIN, Role.GERENTE_COMERCIAL})
