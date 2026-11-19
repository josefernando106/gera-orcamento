from uuid import UUID

from fastapi import APIRouter, HTTPException, Response

from ..auth import User
from ..calc import emb_label
from ..db import user_tx
from ..schemas import Client, ClientIn, LastOrder

router = APIRouter(prefix="/clients", tags=["clientes"])

# Campos necessários para o bloco do cliente no PDF ficar completo.
_COMPLETO = (
    "(c.cnpj is not null and c.endereco is not null and c.bairro is not null"
    " and c.cidade is not null and c.uf is not null and c.cep is not null"
    " and c.telefone is not null) as completo"
)
_SELECT = f"select c.*, {_COMPLETO} from public.clients c"


@router.get("", response_model=list[Client])
def list_clients(user: User, q: str | None = None):
    params: dict = {}
    where = ""
    if q and q.strip():
        digits = "".join(ch for ch in q if ch.isdigit())
        where = " where c.nome ilike %(q)s"
        params = {"q": f"%{q.strip()}%"}
        if digits:
            where += " or regexp_replace(coalesce(c.cnpj, ''), '\\D', '', 'g') like %(qd)s"
            params["qd"] = f"%{digits}%"
    with user_tx(user) as db:
        return db.all(_SELECT + where + " order by c.nome", params)


@router.get("/{client_id}", response_model=Client)
def get_client(client_id: UUID, user: User):
    with user_tx(user) as db:
        row = db.one(_SELECT + " where c.id = %s", [client_id])
    if row is None:
        raise HTTPException(404, "Cliente não encontrado.")
    return row


@router.post("", response_model=Client, status_code=201)
def create_client(body: ClientIn, user: User):
    data = body.model_dump()
    cols = ", ".join(data)
    vals = ", ".join(f"%({k})s" for k in data)
    with user_tx(user) as db:
        row = db.one(f"insert into public.clients ({cols}) values ({vals}) returning id", data)
        assert row is not None
        return db.one(_SELECT + " where c.id = %s", [row["id"]])


@router.put("/{client_id}", response_model=Client)
def update_client(client_id: UUID, body: ClientIn, user: User):
    data = body.model_dump()
    sets = ", ".join(f"{k} = %({k})s" for k in data)
    with user_tx(user) as db:
        n = db.exec(f"update public.clients set {sets} where id = %(id)s", {**data, "id": client_id})
        if n == 0:
            raise HTTPException(404, "Cliente não encontrado.")
        return db.one(_SELECT + " where c.id = %s", [client_id])


@router.delete("/{client_id}", status_code=204)
def delete_client(client_id: UUID, user: User):
    # Orçamentos já gerados continuam salvos (client_id vira null; o snapshot fica).
    with user_tx(user) as db:
        n = db.exec("delete from public.clients where id = %s", [client_id])
    if n == 0:
        raise HTTPException(404, "Cliente não encontrado.")
    return Response(status_code=204)


@router.get("/{client_id}/last-order", response_model=LastOrder | None)
def last_order(client_id: UUID, industry_id: UUID, user: User, exclude: UUID | None = None):
    """Último pedido do cliente nessa indústria, só com produtos que ainda existem no catálogo."""
    with user_tx(user) as db:
        quote = db.one(
            """
            select id, numero, emissao from public.quotes
            where client_id = %s and industry_id = %s and status <> 'cancelado'
              and (%s::uuid is null or id <> %s::uuid)
            order by emissao desc, numero desc limit 1
            """,
            [client_id, industry_id, exclude, exclude],
        )
        if quote is None:
            return None
        items = db.all(
            """
            select p.*, qi.quantidade from public.quote_items qi
            join public.products p on p.id = qi.product_id and p.industry_id = %s
            where qi.quote_id = %s order by qi.posicao
            """,
            [industry_id, quote["id"]],
        )
    items = [
        {**i, "emb_label": emb_label(i["venda_tipo"], i["emb_tipo"], i["unidades_por_emb"])} for i in items
    ]
    return {"quote_id": quote["id"], "numero": quote["numero"], "emissao": quote["emissao"], "items": items}
