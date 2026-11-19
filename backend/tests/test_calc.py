import re
from decimal import Decimal as D

from cota_api.calc import ItemCalc, calcular_totais, emb_label, quantidade_valida
from cota_api.pdf import brl, render_quote_pdf


def test_item_total_do_pdf_do_design():
    # 1501 · Água Sanitária Búfalo 2L: 30 × 33,39 = 1.001,70
    assert ItemCalc(D(30), D("33.39")).total == D("1001.70")


def test_pdf_do_design_qtd_95_total_5845_84():
    itens = (
        [(30, "33.39")] + [(2, "24.15")] * 4 + [(2, "23.91")] * 4 + [(2, "63.41")] * 4
        + [(2, "58.90")] * 2 + [(2, "53.67")] * 3 + [(5, "282.44")] + [(1, "163.76")] * 4
        + [(1, "292.10")] + [(2, "30.16")] + [(1, "30.16")]
        + [(2, "82.73"), (2, "67.19"), (2, "51.65"), (2, "50.90"), (2, "50.90"), (2, "53.79"),
           (2, "52.30"), (2, "26.90"), (2, "36.11")]
    )
    assert len(itens) == 35
    t = calcular_totais([ItemCalc(D(q), D(p)) for q, p in itens], D(0), D(0))
    assert t.qtd_produtos == 95
    assert t.subtotal == D("5845.84")
    assert t.total == D("5845.84")


def test_revisao_do_design_desconto_e_frete():
    # Itens da tela "Revisão e fechamento": subtotal 1.268,30; desconto 10% = 126,83; frete 85,00
    itens = [ItemCalc(D(10), D("28.90")), ItemCalc(D(8), D("42.50")), ItemCalc(D(6), D("61.20")),
             ItemCalc(D(12), D("14.80")), ItemCalc(D(5), D("18.90"))]
    t = calcular_totais(itens, D(10), D(85))
    assert t.subtotal == D("1268.30")
    assert t.desconto_total == D("126.83")
    assert t.total == D("1268.30") - D("126.83") + D("85.00")


def test_total_geral_soma_ipi_e_st():
    itens = [ItemCalc(D(10), D("28.90"), ipi=D(10), st=D(0)),     # 289,00 → IPI 28,90
             ItemCalc(D(8), D("42.50"), ipi=D(5), st=D("2.5"))]   # 340,00 → IPI 17,00 · ST 8,50
    t = calcular_totais(itens, D(0), D(0))
    assert (t.ipi_total, t.st_total) == (D("45.90"), D("8.50"))
    assert t.total == D("629.00") + D("45.90") + D("8.50")


def test_regra_de_embalagem():
    assert quantidade_valida("embalagem", D(30), None) is None
    assert quantidade_valida("embalagem", D("2.5"), None) is not None
    assert quantidade_valida("peso", D(15), D(5)) is None
    assert quantidade_valida("peso", D(12), D(5)) is not None
    assert quantidade_valida("embalagem", D(0), None) is not None


def test_emb_label():
    assert emb_label("embalagem", "CX", 12) == "CX 12"
    assert emb_label("embalagem", "FD", 10) == "FD 10"
    assert emb_label("embalagem", "UN", 1) == "UN"
    assert emb_label("peso", None, None) == "KG"


def test_brl():
    assert brl(D("5845.84"), True) == "R$ 5.845,84"
    assert brl(D("1001.7")) == "1.001,70"


def test_pdf_gera_multiplas_paginas():
    items = [
        {"codigo": f"{1000 + i}", "descricao": f"Produto de teste número {i} com descrição longa",
         "venda_tipo": "embalagem", "emb_tipo": "CX", "unidades_por_emb": 12, "emb_label": "CX 12",
         "quantidade": D(2), "preco": D("10.00"), "ipi": D(0), "st": D(0), "total": D("20.00")}
        for i in range(80)
    ]
    quote = {
        "numero": 7, "emissao": "2026-11-19", "representante_snapshot": {"empresa_razao_social": "REP TESTE"},
        "industry_snapshot": {"razao_social": "Indústria Teste"}, "client_snapshot": {"nome": "Cliente"},
        "items": items, "qtd_produtos": D(160), "subtotal": D(1600), "ipi_total": D(0), "st_total": D(0),
        "desconto_pct": D(0), "desconto_total": D(0), "frete": D(0), "total": D(1600),
        "observacao": "FRETE CIF\nPRAZO 28/35/42 DDF",
    }
    pdf = render_quote_pdf(quote)
    assert pdf.startswith(b"%PDF")
    paginas = re.search(rb"/Count (\d+)", pdf)
    assert paginas and int(paginas.group(1)) >= 2
