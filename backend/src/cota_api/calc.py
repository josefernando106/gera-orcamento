"""Regras de cálculo do orçamento. O servidor é a fonte da verdade dos valores.

Total do item   = quantidade × preço (preço por embalagem ou por kg)
IPI / ST        = soma de (total do item × alíquota do item)
Desconto        = subtotal × desconto%
Total Geral     = subtotal + IPI + ST − desconto + frete
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

CENT = Decimal("0.01")
CEM = Decimal(100)


def money(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class ItemCalc:
    quantidade: Decimal
    preco: Decimal
    ipi: Decimal = Decimal(0)
    st: Decimal = Decimal(0)

    @property
    def total(self) -> Decimal:
        return money(self.quantidade * self.preco)


@dataclass(frozen=True)
class Totais:
    qtd_produtos: Decimal
    subtotal: Decimal
    ipi_total: Decimal
    st_total: Decimal
    desconto_total: Decimal
    frete: Decimal
    total: Decimal


def calcular_totais(itens: list[ItemCalc], desconto_pct: Decimal, frete: Decimal) -> Totais:
    subtotal = sum((i.total for i in itens), Decimal(0))
    ipi = money(sum((i.total * i.ipi / CEM for i in itens), Decimal(0)))
    st = money(sum((i.total * i.st / CEM for i in itens), Decimal(0)))
    desconto = money(subtotal * desconto_pct / CEM)
    frete = money(frete)
    return Totais(
        qtd_produtos=sum((i.quantidade for i in itens), Decimal(0)),
        subtotal=money(subtotal),
        ipi_total=ipi,
        st_total=st,
        desconto_total=desconto,
        frete=frete,
        total=money(subtotal + ipi + st - desconto + frete),
    )


def quantidade_valida(
    venda_tipo: str, quantidade: Decimal, multiplo: Decimal | None
) -> str | None:
    """Retorna a mensagem de erro, ou None se a quantidade respeita a regra de embalagem."""
    if quantidade <= 0:
        return "A quantidade precisa ser maior que zero."
    if venda_tipo == "embalagem":
        if quantidade != quantidade.to_integral_value():
            return "Produtos por embalagem aceitam apenas quantidades inteiras."
        return None
    step = multiplo or Decimal(1)
    if (quantidade % step) != 0:
        return f"Este produto é vendido em múltiplos de {step.normalize():f} kg."
    return None


def emb_label(venda_tipo: str, emb_tipo: str | None, unidades: int | None) -> str:
    """Texto da coluna Emb.: "CX 12", "FD 10", "UN" ou "KG"."""
    if venda_tipo == "peso":
        return "KG"
    if emb_tipo == "UN" or not unidades or unidades == 1:
        return emb_tipo or "UN"
    return f"{emb_tipo} {unidades}"
