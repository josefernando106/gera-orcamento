from decimal import Decimal

from cota_api.routers.clients import _phones_from_body
from cota_api.routers.whatsapp import quote_text, to_wa_number
from cota_api.schemas import ClientIn


def test_numero_whatsapp_adiciona_ddi_e_limpa():
    assert to_wa_number("(67) 99999-0006") == "5567999990006"
    assert to_wa_number("(67) 3321-4400") == "556733214400"
    assert to_wa_number("5567999990006") == "5567999990006"
    # ids de conversa são repassados como estão
    assert to_wa_number("5567999990006@s.whatsapp.net") == "5567999990006@s.whatsapp.net"


def test_telefones_um_principal_sem_vazios_nem_repetidos():
    body = ClientIn(
        nome="Mercadinho",
        telefones=[
            {"numero": "(67) 99999-0006", "rotulo": "Compradora"},
            {"numero": "  ", "rotulo": "vazio"},
            {"numero": "67 99999 0006", "rotulo": "repetido"},
            {"numero": "(67) 3321-4400", "rotulo": "Loja", "principal": True},
        ],
    )
    phones = _phones_from_body(body)
    assert [p["rotulo"] for p in phones] == ["Compradora", "Loja"]
    assert [p["principal"] for p in phones] == [False, True]


def test_telefone_legado_vira_principal():
    phones = _phones_from_body(ClientIn(nome="X", telefone="(67) 99999-0006"))
    assert len(phones) == 1 and phones[0]["principal"] is True
    assert _phones_from_body(ClientIn(nome="X")) == []


def test_texto_do_orcamento():
    q = {
        "numero": 1042,
        "industria_nome": "Búfalo",
        "cliente_nome": "Mercadinho Estrela",
        "items": [
            {
                "descricao": "Desinfetante 750ML",
                "emb_label": "Cx 12",
                "quantidade": Decimal("30.000"),
                "preco": Decimal("24.15"),
                "total": Decimal("724.50"),
            }
        ],
        "desconto_total": Decimal("0"),
        "frete": Decimal("0"),
        "total": Decimal("1250.40"),
        "condicao_pagamento": None,
    }
    texto = quote_text(q)
    assert "*Orçamento nº 1042*" in texto
    assert "30 × R$ 24,15 = R$ 724,50" in texto
    assert "*Total: R$ 1.250,40*" in texto
