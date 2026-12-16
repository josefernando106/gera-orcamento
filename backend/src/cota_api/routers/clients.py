from uuid import UUID

from fastapi import APIRouter, HTTPException, Response

from ..auth import User
from ..calc import emb_label
from ..db import Db, user_tx
from ..schemas import Client, ClientIn, LastOrder

router = APIRouter(prefix="/clients", tags=["clientes"])

# Campos necessários para o bloco do cliente no PDF ficar completo.
_COMPLETO = (
    "(c.cnpj is not null and c.endereco is not null and c.bairro is not null"
    " and c.cidade is not null and c.uf is not null and c.cep is not null"
    " and c.telefone is not null) as completo"
)
_SELECT = f"select c.*, {_COMPLETO} from public.clients c"


def _digits(s: str) -> str:
    return "".join(ch for ch in s if ch.isdigit())


def _phones_from_body(body: ClientIn) -> list[dict]:
    """Telefones normalizados: sem vazios, sem repetidos, exatamente um principal (se houver algum)."""
    raw = body.telefones
    if raw is None:  # legado: só `telefone`
        raw = []
        if body.telefone:
            raw = [{"rotulo": None, "numero": body.telefone, "whatsapp": True, "principal": True}]
    else:
        raw = [p.model_dump() for p in raw]
    out: list[dict] = []
    seen: set[str] = set()
    for p in raw:
        d = _digits(p["numero"] or "")
        if not d or d in seen:
            continue
        seen.add(d)
        out.append({**p, "principal": False})
    if out:
        first_principal = next((i for i, p in enumerate(raw) if p.get("principal") and _digits(p["numero"] or "")), 0)
        wanted = _digits(raw[first_principal]["numero"])
        for p in out:
            if _digits(p["numero"] or "") == wanted:
                p["principal"] = True
                break
    return out


def _save_phones(db: Db, client_id: UUID, phones: list[dict]) -> None:
    db.exec("delete from public.client_phones where client_id = %s", [client_id])
    for p in phones:
        db.exec(
            "insert into public.client_phones (client_id, rotulo, numero, whatsapp, principal)"
            " values (%(client_id)s, %(rotulo)s, %(numero)s, %(whatsapp)s, %(principal)s)",
            {**p, "client_id": client_id},
        )


def _principal(phones: list[dict]) -> str | None:
    return next((p["numero"] for p in phones if p["principal"]), None)


def _attach_phones(db: Db, rows: list[dict]) -> list[dict]:
    if not rows:
        return rows
    phones = db.all(
        "select id, client_id, rotulo, numero, whatsapp, principal from public.client_phones"
        " where client_id = any(%s) order by principal desc, created_at, numero",
        [[r["id"] for r in rows]],
    )
    by_client: dict = {}
    for p in phones:
        by_client.setdefault(p["client_id"], []).append(p)
    return [{**r, "telefones": by_client.get(r["id"], [])} for r in rows]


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
            where += (
                " or exists (select 1 from public.client_phones p"
                " where p.client_id = c.id and p.digitos like %(qd)s)"
            )
    with user_tx(user) as db:
        return _attach_phones(db, db.all(_SELECT + where + " order by c.nome", params))


@router.get("/by-phone", response_model=list[Client])
def clients_by_phone(numero: str, user: User):
    """Clientes que têm este telefone (casa pelos 8 últimos dígitos; telefone não é único)."""
    d = _digits(numero)
    if len(d) < 8:
        return []
    with user_tx(user) as db:
        rows = db.all(
            _SELECT + " where exists (select 1 from public.client_phones p where p.client_id = c.id"
            " and length(p.digitos) >= 8 and right(p.digitos, 8) = right(%s, 8)) order by c.nome",
            [d],
        )
        return _attach_phones(db, rows)


@router.get("/{client_id}", response_model=Client)
def get_client(client_id: UUID, user: User):
    with user_tx(user) as db:
        row = db.one(_SELECT + " where c.id = %s", [client_id])
        if row is not None:
            row = _attach_phones(db, [row])[0]
    if row is None:
        raise HTTPException(404, "Cliente não encontrado.")
    return row


@router.post("", response_model=Client, status_code=201)
def create_client(body: ClientIn, user: User):
    phones = _phones_from_body(body)
    data = body.model_dump(exclude={"telefones"})
    data["telefone"] = _principal(phones)
    cols = ", ".join(data)
    vals = ", ".join(f"%({k})s" for k in data)
    with user_tx(user) as db:
        row = db.one(f"insert into public.clients ({cols}) values ({vals}) returning id", data)
        assert row is not None
        _save_phones(db, row["id"], phones)
        created = db.one(_SELECT + " where c.id = %s", [row["id"]])
        assert created is not None
        return _attach_phones(db, [created])[0]


@router.put("/{client_id}", response_model=Client)
def update_client(client_id: UUID, body: ClientIn, user: User):
    phones = _phones_from_body(body)
    data = body.model_dump(exclude={"telefones"})
    data["telefone"] = _principal(phones)
    sets = ", ".join(f"{k} = %({k})s" for k in data)
    with user_tx(user) as db:
        n = db.exec(f"update public.clients set {sets} where id = %(id)s", {**data, "id": client_id})
        if n == 0:
            raise HTTPException(404, "Cliente não encontrado.")
        _save_phones(db, client_id, phones)
        updated = db.one(_SELECT + " where c.id = %s", [client_id])
        assert updated is not None
        return _attach_phones(db, [updated])[0]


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
