from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

Texto = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
TextoObrigatorio = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
UF = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Z]{2}$")]
Percentual = Annotated[Decimal, Field(ge=0, le=100, max_digits=5, decimal_places=2)]
Dinheiro = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]

Status = Literal["rascunho", "enviado", "aprovado", "cancelado"]


def _vazio_para_none(v: object) -> object:
    if isinstance(v, str) and not v.strip():
        return None
    return v


class _Base(BaseModel):
    model_config = ConfigDict(extra="forbid")

    @field_validator("*", mode="before")
    @classmethod
    def _limpar(cls, v: object) -> object:
        return _vazio_para_none(v)


# ---------------------------------------------------------------------------
# Perfil
# ---------------------------------------------------------------------------
class ProfileIn(_Base):
    login: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[a-z0-9._-]{3,40}$")] | None = None
    nome: Texto | None = None
    vendedor: Annotated[str, StringConstraints(strip_whitespace=True, max_length=10)] | None = None
    empresa_razao_social: Texto | None = None
    empresa_endereco: Texto | None = None
    empresa_cidade: Texto | None = None
    empresa_uf: UF | None = None
    empresa_cep: Texto | None = None
    empresa_fone: Texto | None = None
    empresa_email: Texto | None = None


class Profile(BaseModel):
    id: UUID
    login: str | None
    nome: str | None
    vendedor: str | None
    empresa_razao_social: str | None
    empresa_endereco: str | None
    empresa_cidade: str | None
    empresa_uf: str | None
    empresa_cep: str | None
    empresa_fone: str | None
    empresa_email: str | None


# ---------------------------------------------------------------------------
# Indústrias
# ---------------------------------------------------------------------------
class IndustryIn(_Base):
    razao_social: TextoObrigatorio
    nome_fantasia: Texto | None = None
    cnpj: Texto | None = None
    inscricao_estadual: Texto | None = None
    cep: Texto | None = None
    uf: UF | None = None
    endereco: Texto | None = None
    bairro: Texto | None = None
    cidade: Texto | None = None
    contato_nome: Texto | None = None
    contato_fone: Texto | None = None
    contato_email: Texto | None = None
    logo_path: Texto | None = None


class Industry(BaseModel):
    id: UUID
    razao_social: str
    nome_fantasia: str | None
    cnpj: str | None
    inscricao_estadual: str | None
    cep: str | None
    uf: str | None
    endereco: str | None
    bairro: str | None
    cidade: str | None
    contato_nome: str | None
    contato_fone: str | None
    contato_email: str | None
    logo_path: str | None
    produtos: int = 0


# ---------------------------------------------------------------------------
# Clientes
# ---------------------------------------------------------------------------
class PhoneIn(_Base):
    rotulo: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] | None = None
    numero: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)] | None = None
    whatsapp: bool = True
    principal: bool = False


class Phone(BaseModel):
    id: UUID
    rotulo: str | None
    numero: str
    whatsapp: bool
    principal: bool


class ClientIn(_Base):
    nome: TextoObrigatorio
    # Legado: se `telefones` não vier, este vira o único telefone (principal).
    telefone: Texto | None = None
    # Lista completa de telefones. Quando enviada, substitui os atuais.
    telefones: list[PhoneIn] | None = Field(default=None, max_length=20)
    contato: Texto | None = None
    cnpj: Texto | None = None
    inscricao_estadual: Texto | None = None
    email: Texto | None = None
    cep: Texto | None = None
    uf: UF | None = None
    endereco: Texto | None = None
    bairro: Texto | None = None
    cidade: Texto | None = None
    foto_path: Texto | None = None


class Client(BaseModel):
    id: UUID
    nome: str
    telefone: str | None
    contato: str | None
    cnpj: str | None
    inscricao_estadual: str | None
    email: str | None
    cep: str | None
    uf: str | None
    endereco: str | None
    bairro: str | None
    cidade: str | None
    origem: Literal["manual", "whatsapp"]
    foto_path: str | None
    completo: bool
    telefones: list[Phone] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Produtos
# ---------------------------------------------------------------------------
class ProductIn(_Base):
    industry_id: UUID
    codigo: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=40)]
    descricao: TextoObrigatorio
    venda_tipo: Literal["embalagem", "peso"]
    emb_tipo: Literal["CX", "FD", "PCT", "DP", "UN"] | None = None
    unidades_por_emb: Annotated[int, Field(gt=0, le=100000)] | None = None
    multiplo: Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=3)] | None = None
    preco: Dinheiro
    ipi: Percentual = Decimal(0)
    st: Percentual = Decimal(0)

    @model_validator(mode="after")
    def _regra_embalagem(self) -> "ProductIn":
        if self.venda_tipo == "embalagem":
            if self.emb_tipo is None:
                raise ValueError("Informe o tipo de embalagem.")
            if self.emb_tipo == "UN":
                self.unidades_por_emb = 1
            if self.unidades_por_emb is None:
                raise ValueError("Informe as unidades por embalagem.")
            self.multiplo = None
        else:
            if self.multiplo is None:
                self.multiplo = Decimal(1)
            self.emb_tipo = None
            self.unidades_por_emb = None
        return self


class Product(BaseModel):
    id: UUID
    industry_id: UUID
    codigo: str
    descricao: str
    venda_tipo: Literal["embalagem", "peso"]
    emb_tipo: str | None
    unidades_por_emb: int | None
    multiplo: Decimal | None
    preco: Decimal
    ipi: Decimal
    st: Decimal
    emb_label: str


class ProductPage(BaseModel):
    items: list[Product]
    total: int
    page: int
    page_size: int


# ---------------------------------------------------------------------------
# Orçamentos
# ---------------------------------------------------------------------------
class QuoteItemIn(_Base):
    product_id: UUID
    quantidade: Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=3)]


class QuoteIn(_Base):
    industry_id: UUID
    client_id: UUID
    status: Status | None = None
    emissao: date | None = None
    desconto_pct: Percentual = Decimal(0)
    frete: Dinheiro = Decimal(0)
    condicao_pagamento: Texto | None = None
    transportadora: Texto | None = None
    transportadora_fone: Texto | None = None
    observacao: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None = None
    items: list[QuoteItemIn] = Field(default_factory=list, max_length=1000)

    @model_validator(mode="after")
    def _sem_duplicados(self) -> "QuoteIn":
        ids = [i.product_id for i in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("O mesmo produto aparece mais de uma vez no orçamento.")
        return self


class QuoteStatusIn(_Base):
    status: Status


class QuoteItem(BaseModel):
    id: UUID
    posicao: int
    product_id: UUID | None
    codigo: str
    descricao: str
    venda_tipo: Literal["embalagem", "peso"]
    emb_tipo: str | None
    unidades_por_emb: int | None
    multiplo: Decimal | None
    emb_label: str
    quantidade: Decimal
    preco: Decimal
    ipi: Decimal
    st: Decimal
    total: Decimal


class QuoteSummary(BaseModel):
    id: UUID
    numero: int
    status: Status
    emissao: date
    industry_id: UUID | None
    client_id: UUID | None
    cliente_nome: str
    industria_nome: str
    total: Decimal
    updated_at: datetime


class Quote(QuoteSummary):
    industry_snapshot: dict
    client_snapshot: dict
    representante_snapshot: dict
    desconto_pct: Decimal
    frete: Decimal
    condicao_pagamento: str | None
    transportadora: str | None
    transportadora_fone: str | None
    observacao: str | None
    qtd_produtos: Decimal
    subtotal: Decimal
    ipi_total: Decimal
    st_total: Decimal
    desconto_total: Decimal
    items: list[QuoteItem]


class LastOrderItem(Product):
    quantidade: Decimal


class LastOrder(BaseModel):
    quote_id: UUID
    numero: int
    emissao: date
    items: list[LastOrderItem]


class Dashboard(BaseModel):
    orcamentos_mes: int
    valor_total_mes: Decimal
    pendentes_envio: int
    ultimos: list[QuoteSummary]
