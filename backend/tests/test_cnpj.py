import pytest

from app.core.cnpj import InvalidCNPJError, format_cnpj, is_valid_cnpj, parse_cnpj


@pytest.mark.parametrize(
    "value",
    [
        "11.222.333/0001-81",
        "11222333000181",
        " 11 222 333 0001 81 ",
        "12.ABC.345/01DE-35",  # exemplo oficial da Receita (CNPJ alfanumérico)
        "12abc34501de35",
    ],
)
def test_valid(value):
    assert is_valid_cnpj(value)


@pytest.mark.parametrize(
    "value",
    [
        "11.222.333/0001-82",  # DV errado
        "00000000000000",  # todos iguais
        "1122233300018",  # curto
        "112223330001811",  # longo
        "12.ABC.345/01DE-3A",  # DV não numérico
        "12.ABC.345/01DE-36",
        "11.222.333/0001-8!",
        "",
    ],
)
def test_invalid(value):
    assert not is_valid_cnpj(value)


def test_parse_normalizes():
    assert parse_cnpj("12.abc.345/01de-35") == "12ABC34501DE35"
    with pytest.raises(InvalidCNPJError):
        parse_cnpj("123")


def test_format():
    assert format_cnpj("11222333000181") == "11.222.333/0001-81"
    assert format_cnpj("12ABC34501DE35") == "12.ABC.345/01DE-35"
