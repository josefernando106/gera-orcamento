"""PDF do orçamento no modelo da nota (A4, pode ocupar mais de uma página)."""

from datetime import date
from decimal import Decimal
from io import BytesIO
from typing import Any

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .calc import emb_label

MARGIN = 12 * mm
PAGE_W, PAGE_H = A4
WIDTH = PAGE_W - 2 * MARGIN
LINE = 0.6
RED = colors.HexColor("#d40000")

_base = ParagraphStyle("base", fontName="Helvetica", fontSize=8, leading=10)
S = {
    "base": _base,
    "small": ParagraphStyle("small", parent=_base, fontSize=7, leading=9),
    "rep": ParagraphStyle("rep", parent=_base, fontName="Helvetica-Bold", fontSize=9.5, leading=12),
    "industria": ParagraphStyle("ind", parent=_base, fontName="Helvetica-Bold", fontSize=12, leading=15),
    "label": ParagraphStyle("label", parent=_base, fontSize=7, leading=9),
    "value": ParagraphStyle("value", parent=_base, fontName="Helvetica-Bold", fontSize=8.5, leading=11),
    "th": ParagraphStyle("th", parent=_base, fontSize=7, leading=9, alignment=TA_CENTER),
    "td": ParagraphStyle("td", parent=_base, fontName="Helvetica-Bold", fontSize=7, leading=9),
    "tdc": ParagraphStyle("tdc", parent=_base, fontName="Helvetica-Bold", fontSize=7, leading=9,
                          alignment=TA_CENTER),
    "tot_l": ParagraphStyle("tot_l", parent=_base, fontSize=9, leading=12),
    "tot_v": ParagraphStyle("tot_v", parent=_base, fontName="Helvetica-Bold", fontSize=9, leading=12),
    "tot_vr": ParagraphStyle("tot_vr", parent=_base, fontName="Helvetica-Bold", fontSize=9, leading=12,
                             alignment=TA_RIGHT),
    "obs": ParagraphStyle("obs", parent=_base, fontName="Helvetica-Bold", fontSize=9.5, leading=12,
                          textColor=RED),
}


def _esc(text: Any) -> str:
    if text is None:
        return ""
    return str(text).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def brl(value: Decimal | float | None, prefix: bool = False) -> str:
    v = Decimal(value or 0).quantize(Decimal("0.01"))
    s = f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$ {s}" if prefix else s


def qtd(value: Decimal) -> str:
    v = Decimal(value).normalize()
    if v == v.to_integral_value():
        return f"{int(v)}"
    return f"{v:f}".replace(".", ",")


def pct(value: Decimal | None) -> str:
    return qtd(Decimal(value or 0))


def _p(text: Any, style: str = "base") -> Paragraph:
    return Paragraph(_esc(text), S[style])


def _lv(label: str, value: Any) -> Paragraph:
    """"Label: VALOR" na mesma linha, como no formulário em papel."""
    return Paragraph(
        f'<font size="7">{_esc(label)}</font>&nbsp;&nbsp;<b><font size="8.5">{_esc(value)}</font></b>',
        S["base"],
    )


def _box(rows: list[list[Any]], widths: list[float], extra: list | None = None) -> Table:
    t = Table(rows, colWidths=widths)
    style = [
        ("BOX", (0, 0), (-1, -1), LINE, colors.black),
        ("INNERGRID", (0, 0), (-1, -1), LINE, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 2.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
    ]
    t.setStyle(TableStyle(style + (extra or [])))
    return t


def _fmt_date(d: Any) -> str:
    if isinstance(d, date):
        return d.strftime("%d/%m/%Y")
    return str(d or "")


class _NumberedCanvas(rl_canvas.Canvas):
    """Escreve "Página x de y" no rodapé (precisa conhecer o total de páginas)."""

    def __init__(self, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self._pages: list[dict] = []

    def showPage(self) -> None:
        self._pages.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        total = len(self._pages)
        for state in self._pages:
            self.__dict__.update(state)
            self.setFont("Helvetica", 7)
            self.setFillColor(colors.HexColor("#555555"))
            self.drawRightString(PAGE_W - MARGIN, MARGIN / 2, f"Página {self._pageNumber} de {total}")
            super().showPage()
        super().save()


def render_quote_pdf(quote: dict[str, Any], logo: bytes | None = None) -> bytes:
    rep = quote.get("representante_snapshot") or {}
    ind = quote.get("industry_snapshot") or {}
    cli = quote.get("client_snapshot") or {}
    story: list[Any] = []

    # 1) Cabeçalho do representante + nº / emissão / vendedor
    cidade_uf = " - ".join(x for x in [rep.get("empresa_cidade"), rep.get("empresa_uf")] if x)
    endereco = " ".join(
        x for x in [rep.get("empresa_endereco"), f"CEP {rep['empresa_cep']}" if rep.get("empresa_cep") else None] if x
    )
    rep_lines = [f'<font name="Helvetica-Bold" size="9.5">{_esc(rep.get("empresa_razao_social") or rep.get("nome") or "")}</font>']
    for line in [endereco, cidade_uf.upper(),
                 f"Fone: {rep['empresa_fone']}" if rep.get("empresa_fone") else None,
                 f"Email: {rep['empresa_email']}" if rep.get("empresa_email") else None]:
        if line:
            rep_lines.append(_esc(line))
    rep_par = Paragraph("<br/>".join(rep_lines), ParagraphStyle("rp", parent=S["base"], leading=10.5))
    right_w = 60 * mm
    meta = Table(
        [
            [_lv("Orçamento:", quote["numero"])],
            [_lv("Emissão:", _fmt_date(quote.get("emissao")))],
            [_lv("Vendedor:", rep.get("vendedor") or "")],
        ],
        colWidths=[right_w],
        rowHeights=[9 * mm, 9 * mm, 9 * mm],
    )
    meta.setStyle(TableStyle([
        ("LINEBELOW", (0, 0), (-1, 1), LINE, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
    ]))
    header = Table([[rep_par, meta]], colWidths=[WIDTH - right_w, right_w])
    header.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), LINE, colors.black),
        ("LINEBEFORE", (1, 0), (1, 0), LINE, colors.black),
        ("VALIGN", (0, 0), (0, 0), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (0, 0), 6),
        ("LEFTPADDING", (1, 0), (1, 0), 0),
        ("RIGHTPADDING", (1, 0), (1, 0), 0),
        ("TOPPADDING", (1, 0), (1, 0), 0),
        ("BOTTOMPADDING", (1, 0), (1, 0), 0),
    ]))
    story += [header, Spacer(1, 2 * mm)]

    # 2) Indústria (razão social em destaque, logo opcional)
    ind_name = Paragraph(_esc((ind.get("razao_social") or "").upper()), S["industria"])
    if logo:
        try:
            img_reader = ImageReader(BytesIO(logo))
            iw, ih = img_reader.getSize()
            h = 10 * mm
            w = min(30 * mm, h * iw / ih)
            img = Image(BytesIO(logo), width=w, height=h)
            ind_row = _box([[img, ind_name]], [w + 6, WIDTH - w - 6])
        except (OSError, ValueError):  # imagem inválida não pode impedir o PDF
            ind_row = _box([[ind_name]], [WIDTH])
    else:
        ind_row = _box([[ind_name]], [WIDTH])
    story.append(ind_row)

    # 3) Bloco do cliente
    cidade = " - ".join(x for x in [cli.get("cidade"), cli.get("uf")] if x)
    story += [
        _box([[_lv("Cliente:", (cli.get("nome") or "").upper()), _lv("Fone:", cli.get("telefone"))]],
             [WIDTH * 0.75, WIDTH * 0.25]),
        _box([[_lv("Endereço:", (cli.get("endereco") or "").upper()), _lv("Bairro:", (cli.get("bairro") or "").upper())]],
             [WIDTH * 0.62, WIDTH * 0.38]),
        _box([[_lv("Cidade:", cidade.upper()), _lv("CEP:", cli.get("cep")), _lv("Estado:", cli.get("uf"))]],
             [WIDTH * 0.53, WIDTH * 0.22, WIDTH * 0.25]),
        _box([[_lv("CNPJ:", cli.get("cnpj")), _lv("Insc. Est.:", cli.get("inscricao_estadual"))]],
             [WIDTH * 0.53, WIDTH * 0.47]),
        _box([[_lv("Contato:", (cli.get("contato") or "").upper()), _lv("Email:", cli.get("email"))]],
             [WIDTH * 0.45, WIDTH * 0.55]),
    ]

    # 4) Itens
    widths = [16 * mm, 0, 15 * mm, 17 * mm, 20 * mm, 9 * mm, 9 * mm, 20 * mm]
    widths[1] = WIDTH - sum(widths)
    head = [_p(h, "th") for h in
            ["Código", "Produto", "Emb.", "Quantidade", "Preço Unitário", "%IPI", "%ST", "Total"]]
    head[1] = Paragraph("Produto", S["label"])
    rows = [head]
    for it in quote.get("items", []):
        rows.append([
            _p(it["codigo"], "tdc"),
            _p(it["descricao"], "td"),
            _p(it.get("emb_label") or emb_label(it["venda_tipo"], it["emb_tipo"], it["unidades_por_emb"]), "tdc"),
            _p(qtd(it["quantidade"]), "tdc"),
            _p(brl(it["preco"]), "tdc"),
            _p(pct(it["ipi"]), "tdc"),
            _p(pct(it["st"]), "tdc"),
            _p(brl(it["total"]), "tdc"),
        ])
    items = Table(rows, colWidths=widths, repeatRows=1)
    items.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), LINE, colors.black),
        ("INNERGRID", (0, 0), (-1, -1), LINE, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    story.append(items)

    # 5) Totais
    total_orc = Decimal(quote["subtotal"]) + Decimal(quote["ipi_total"]) + Decimal(quote["st_total"])
    tot = Table(
        [
            [_p("Quantidade de Produtos:", "tot_l"), _p(qtd(quote["qtd_produtos"]), "tot_v"),
             _p("IPI:", "tot_l"), _p(brl(quote["ipi_total"], True), "tot_v"),
             _p("Total Orçamento:", "tot_l"), _p(brl(total_orc, True), "tot_vr")],
            [_p("Desconto:", "tot_l"), _p(f"{pct(quote['desconto_pct'])} %", "tot_v"),
             _p("ST:", "tot_l"), _p(brl(quote["st_total"], True), "tot_v"),
             _p("Total de Desconto:", "tot_l"), _p(brl(quote["desconto_total"], True), "tot_vr")],
            [_p("Frete:", "tot_l"), _p(brl(quote["frete"], True), "tot_v"),
             "", "",
             Paragraph("<b>Total Geral:</b>", S["tot_l"]), _p(brl(quote["total"], True), "tot_vr")],
        ],
        colWidths=[44 * mm, 22 * mm, WIDTH - 158 * mm, 28 * mm, 34 * mm, 30 * mm],
    )
    tot.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), LINE, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (2, 0), (2, -1), "RIGHT"),
        ("TOPPADDING", (0, 0), (-1, -1), 1.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
    ]))
    story.append(tot)
    story.append(Spacer(1, 2 * mm))

    # 6) Pagamento, transportadora, observação
    story.append(_box([[_lv("Condição de pagamento:", quote.get("condicao_pagamento"))]], [WIDTH]))
    story.append(Spacer(1, 1.5 * mm))
    story.append(_box(
        [[_lv("Transportadora:", quote.get("transportadora")), _lv("Fone:", quote.get("transportadora_fone"))]],
        [WIDTH * 0.68, WIDTH * 0.32],
        [("INNERGRID", (0, 0), (-1, -1), 0, colors.white)],
    ))
    story.append(Spacer(1, 1.5 * mm))
    obs = (quote.get("observacao") or "").strip()
    obs_par = Paragraph(_esc(obs).replace("\n", "<br/>"), S["obs"])
    obs_box = Table([[Paragraph("Observação:", S["label"]), obs_par]], colWidths=[22 * mm, WIDTH - 22 * mm],
                    minRowHeights=[35 * mm])
    obs_box.setStyle(TableStyle([
        ("BOX", (0, 0), (-1, -1), LINE, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(obs_box)

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN, topMargin=MARGIN, bottomMargin=MARGIN,
        title=f"Orçamento {quote['numero']}", author=rep.get("empresa_razao_social") or "Gerar Orçamento",
    )
    doc.build(story, canvasmaker=_NumberedCanvas)
    return buf.getvalue()
