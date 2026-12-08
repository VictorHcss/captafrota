"""Normalização e validação de CNPJ (numérico e alfanumérico).

A partir de julho/2026 a Receita Federal passou a emitir CNPJs alfanuméricos:
as 12 primeiras posições aceitam [0-9A-Z] e os 2 dígitos verificadores continuam
numéricos. O cálculo do DV usa o valor ASCII do caractere menos 48, o que mantém
compatibilidade total com os CNPJs numéricos antigos.
"""

import re

_STRIP_RE = re.compile(r"[\s./-]")
_SHAPE_RE = re.compile(r"^[0-9A-Z]{12}[0-9]{2}$")
_W1 = (5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2)
_W2 = (6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2)


class InvalidCNPJError(ValueError):
    pass


def _dv(chars: str, weights: tuple[int, ...]) -> int:
    total = sum((ord(c) - 48) * w for c, w in zip(chars, weights, strict=True))
    r = total % 11
    return 0 if r < 2 else 11 - r


def normalize_cnpj(value: str) -> str:
    """Remove pontuação e coloca em maiúsculas (não valida)."""
    return _STRIP_RE.sub("", value).upper()


def is_valid_cnpj(value: str) -> bool:
    cnpj = normalize_cnpj(value)
    if not _SHAPE_RE.fullmatch(cnpj) or len(set(cnpj)) == 1:
        return False
    d1 = _dv(cnpj[:12], _W1)
    d2 = _dv(cnpj[:12] + str(d1), _W2)
    return cnpj[12:] == f"{d1}{d2}"


def parse_cnpj(value: str) -> str:
    """Normaliza e valida; devolve os 14 caracteres ou lança InvalidCNPJError."""
    cnpj = normalize_cnpj(value)
    if not is_valid_cnpj(cnpj):
        raise InvalidCNPJError("CNPJ inválido.")
    return cnpj


def format_cnpj(value: str) -> str:
    c = normalize_cnpj(value)
    if len(c) != 14:
        return value
    return f"{c[:2]}.{c[2:5]}.{c[5:8]}/{c[8:12]}-{c[12:]}"
