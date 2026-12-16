from datetime import date
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from psycopg.types.json import Jsonb

from ..auth import User
from ..calc import ItemCalc, calcular_totais, emb_label, quantidade_valida
from ..db import Db, user_tx
from ..pdf import render_quote_pdf
from ..schemas import Dashboard, LastOrder, Quote, QuoteIn, QuoteStatusIn, QuoteSummary
from ..storage import download_image

router = APIRouter(tags=["orçamentos"])

_SUMMARY = """
select q.id, q.numero, q.status, q.emissao, q.industry_id, q.client_id, q.total, q.updated_at,
       coalesce(q.client_snapshot ->> 'nome', '—') as cliente_nome,
       coalesce(q.industry_snapshot ->> 'nome_fantasia', q.industry_snapshot ->> 'razao_social', '—')
         as industria_nome
from public.quotes q
"""

_FULL = """
select q.*,
       coalesce(q.client_snapshot ->> 'nome', '—') as cliente_nome,
       coalesce(q.industry_snapshot ->> 'nome_fantasia', q.industry_snapshot ->> 'razao_social', '—')
         as industria_nome
from public.quotes q
"""

_INDUSTRY_SNAPSHOT_COLS = (
    "razao_social", "nome_fantasia", "cnpj", "inscricao_estadual", "cep", "uf", "endereco",
    "bairro", "cidade", "contato_nome", "contato_fone", "contato_email", "logo_path",
)
_CLIENT_SNAPSHOT_COLS = (
    "nome", "telefone", "contato", "cnpj", "inscricao_estadual", "email", "cep", "uf",
    "endereco", "bairro", "cidade",
)
_REP_SNAPSHOT_COLS = (
    "nome", "vendedor", "empresa_razao_social", "empresa_endereco", "empresa_cidade",
    "empresa_uf", "empresa_cep", "empresa_fone", "empresa_email",
)


def _item_out(row: dict) -> dict:
    return {**row, "emb_label": emb_label(row["venda_tipo"], row["emb_tipo"], row["unidades_por_emb"])}


def _load_quote(db: Db, quote_id: UUID) -> dict | None:
    q = db.one(_FULL + " where q.id = %s", [quote_id])
    if q is None:
        return None
    items = db.all(
        "select * from public.quote_items where quote_id = %s order by posicao", [quote_id]
    )
    q["items"] = [_item_out(i) for i in items]
    return q


@router.get("/quotes", response_model=list[QuoteSummary])
def list_quotes(
    user: User,
    q: str | None = None,
    industry_id: UUID | None = None,
    client_id: UUID | None = None,
    status: str | None = None,
    limit: int = Query(200, ge=1, le=1000),
):
    conds: list[str] = []
    params: dict = {"lim": limit}
    if q and q.strip():
        term = q.strip().lstrip("0") or "0"
        conds.append("(q.client_snapshot ->> 'nome' ilike %(q)s or q.numero::text = %(num)s)")
        params.update(q=f"%{q.strip()}%", num=term)
    if industry_id:
        conds.append("q.industry_id = %(ind)s")
        params["ind"] = industry_id
    if client_id:
        conds.append("q.client_id = %(cli)s")
        params["cli"] = client_id
    if status:
        conds.append("q.status = %(st)s")
        params["st"] = status
    where = (" where " + " and ".join(conds)) if conds else ""
    with user_tx(user) as db:
        return db.all(_SUMMARY + where + " order by q.numero desc limit %(lim)s", params)


@router.get("/quotes/{quote_id}", response_model=Quote)
def get_quote(quote_id: UUID, user: User):
    with user_tx(user) as db:
        quote = _load_quote(db, quote_id)
    if quote is None:
        raise HTTPException(404, "Orçamento não encontrado.")
    return quote


@router.get("/quotes/{quote_id}/repeat", response_model=LastOrder)
def repeat_quote(quote_id: UUID, user: User):
    """Itens de um orçamento antigo com os produtos/preços ATUAIS do catálogo (para repetir a compra)."""
    with user_tx(user) as db:
        q = db.one("select id, numero, emissao, industry_id from public.quotes where id = %s", [quote_id])
        if q is None or q["industry_id"] is None:
            raise HTTPException(404, "Orçamento não encontrado.")
        items = db.all(
            """
            select p.*, qi.quantidade from public.quote_items qi
            join public.products p on p.id = qi.product_id and p.industry_id = %s
            where qi.quote_id = %s order by qi.posicao
            """,
            [q["industry_id"], quote_id],
        )
    return {"quote_id": q["id"], "numero": q["numero"], "emissao": q["emissao"], "items": [_item_out(i) for i in items]}


@router.put("/quotes/{quote_id}", response_model=Quote)
def save_quote(quote_id: UUID, body: QuoteIn, user: User):
    """Cria ou atualiza (upsert) — o id vem do aparelho, então reenviar é seguro."""
    with user_tx(user) as db:
        existing = db.one(
            "select id, status, emissao, industry_id, client_id, industry_snapshot, client_snapshot,"
            " representante_snapshot from public.quotes where id = %s for update",
            [quote_id],
        )
        is_draft = existing is None or existing["status"] == "rascunho"

        industry = db.one("select * from public.industries where id = %s", [body.industry_id])
        client = db.one("select * from public.clients where id = %s", [body.client_id])
        profile = db.one("select * from public.profiles where id = auth.uid()")
        if industry is None:
            raise HTTPException(422, "Indústria não encontrada.")
        if client is None:
            raise HTTPException(422, "Cliente não encontrado.")
        assert profile is not None

        # Itens: rascunho usa o preço atual do catálogo; orçamento já enviado
        # mantém o preço gravado dos itens que já existiam.
        old_items = {}
        if existing is not None:
            for it in db.all("select * from public.quote_items where quote_id = %s", [quote_id]):
                if it["product_id"] is not None:
                    old_items[it["product_id"]] = it
        product_ids = [i.product_id for i in body.items]
        products = {
            p["id"]: p
            for p in db.all(
                "select * from public.products where id = any(%s) and industry_id = %s",
                [product_ids, body.industry_id],
            )
        }

        rows = []
        for pos, item in enumerate(body.items, start=1):
            src = old_items.get(item.product_id) if not is_draft else None
            if src is None:
                src = products.get(item.product_id)
            if src is None:
                src = old_items.get(item.product_id)  # produto excluído: mantém o snapshot
            if src is None:
                raise HTTPException(422, f"Produto do item {pos} não pertence ao catálogo da indústria.")
            erro = quantidade_valida(src["venda_tipo"], item.quantidade, src["multiplo"])
            if erro:
                raise HTTPException(422, f"{src['codigo']} · {src['descricao']}: {erro}")
            calc = ItemCalc(item.quantidade, src["preco"], src["ipi"], src["st"])
            rows.append({
                "posicao": pos,
                "product_id": item.product_id,
                "codigo": src["codigo"],
                "descricao": src["descricao"],
                "venda_tipo": src["venda_tipo"],
                "emb_tipo": src["emb_tipo"],
                "unidades_por_emb": src["unidades_por_emb"],
                "multiplo": src["multiplo"],
                "quantidade": item.quantidade,
                "preco": src["preco"],
                "ipi": src["ipi"],
                "st": src["st"],
                "total": calc.total,
                "_calc": calc,
            })

        totais = calcular_totais([r.pop("_calc") for r in rows], body.desconto_pct, body.frete)

        refresh = is_draft or existing is None
        ind_snap = {k: industry[k] for k in _INDUSTRY_SNAPSHOT_COLS} if (
            refresh or existing["industry_id"] != body.industry_id) else existing["industry_snapshot"]
        cli_snap = {k: client[k] for k in _CLIENT_SNAPSHOT_COLS} if (
            refresh or existing["client_id"] != body.client_id) else existing["client_snapshot"]
        rep_snap = {k: profile[k] for k in _REP_SNAPSHOT_COLS} if refresh else existing[
            "representante_snapshot"]

        values = {
            "id": quote_id,
            "status": body.status or (existing["status"] if existing else "rascunho"),
            # Rascunho ganha a data do dia ao ser salvo; orçamento já emitido mantém a data original.
            "emissao": body.emissao or (date.today() if is_draft else existing["emissao"]),
            "industry_id": body.industry_id,
            "client_id": body.client_id,
            "industry_snapshot": Jsonb(ind_snap),
            "client_snapshot": Jsonb(cli_snap),
            "representante_snapshot": Jsonb(rep_snap),
            "desconto_pct": body.desconto_pct,
            "frete": totais.frete,
            "condicao_pagamento": body.condicao_pagamento,
            "transportadora": body.transportadora,
            "transportadora_fone": body.transportadora_fone,
            "observacao": body.observacao,
            "qtd_produtos": totais.qtd_produtos,
            "subtotal": totais.subtotal,
            "ipi_total": totais.ipi_total,
            "st_total": totais.st_total,
            "desconto_total": totais.desconto_total,
            "total": totais.total,
        }

        if existing is None:
            num = db.one(
                "update public.profiles set next_quote_number = next_quote_number + 1"
                " where id = auth.uid() returning next_quote_number - 1 as numero"
            )
            assert num is not None
            values["numero"] = num["numero"]
            cols = ", ".join(values)
            vals = ", ".join(f"%({k})s" for k in values)
            db.exec(f"insert into public.quotes ({cols}) values ({vals})", values)
        else:
            sets = ", ".join(f"{k} = %({k})s" for k in values if k != "id")
            db.exec(f"update public.quotes set {sets} where id = %(id)s", values)
            db.exec("delete from public.quote_items where quote_id = %s", [quote_id])

        if rows:
            with db.conn.cursor() as cur:
                cur.executemany(
                    "insert into public.quote_items (quote_id, posicao, product_id, codigo, descricao,"
                    " venda_tipo, emb_tipo, unidades_por_emb, multiplo, quantidade, preco, ipi, st, total)"
                    " values (%(quote_id)s, %(posicao)s, %(product_id)s, %(codigo)s, %(descricao)s,"
                    " %(venda_tipo)s, %(emb_tipo)s, %(unidades_por_emb)s, %(multiplo)s, %(quantidade)s,"
                    " %(preco)s, %(ipi)s, %(st)s, %(total)s)",
                    [{**r, "quote_id": quote_id} for r in rows],
                )
        quote = _load_quote(db, quote_id)
    return quote


@router.patch("/quotes/{quote_id}/status", response_model=Quote)
def set_status(quote_id: UUID, body: QuoteStatusIn, user: User):
    with user_tx(user) as db:
        n = db.exec("update public.quotes set status = %s where id = %s", [body.status, quote_id])
        if n == 0:
            raise HTTPException(404, "Orçamento não encontrado.")
        return _load_quote(db, quote_id)


@router.delete("/quotes/{quote_id}", status_code=204)
def delete_quote(quote_id: UUID, user: User):
    with user_tx(user) as db:
        row = db.one("select status from public.quotes where id = %s", [quote_id])
        if row is None:
            raise HTTPException(404, "Orçamento não encontrado.")
        if row["status"] != "rascunho":
            raise HTTPException(409, "Só rascunhos podem ser excluídos. Use o status Cancelado.")
        db.exec("delete from public.quotes where id = %s", [quote_id])
    return Response(status_code=204)


@router.get("/quotes/{quote_id}/pdf")
def quote_pdf(quote_id: UUID, user: User):
    with user_tx(user) as db:
        quote = _load_quote(db, quote_id)
    if quote is None:
        raise HTTPException(404, "Orçamento não encontrado.")
    logo = None
    logo_path = quote["industry_snapshot"].get("logo_path")
    if logo_path:
        logo = download_image(user, logo_path)
    pdf = render_quote_pdf(quote, logo)
    filename = f"orcamento-{quote['numero']:04d}.pdf"
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )


@router.get("/dashboard", response_model=Dashboard)
def dashboard(user: User):
    with user_tx(user) as db:
        mes = db.one(
            """
            select count(*)::int as n,
                   coalesce(sum(total) filter (where status <> 'cancelado'), 0) as valor
            from public.quotes
            where date_trunc('month', emissao) = date_trunc('month', current_date)
            """
        )
        pend = db.one("select count(*)::int as n from public.quotes where status = 'rascunho'")
        ultimos = db.all(_SUMMARY + " order by q.numero desc limit 5")
    assert mes is not None and pend is not None
    return {
        "orcamentos_mes": mes["n"],
        "valor_total_mes": mes["valor"] or Decimal(0),
        "pendentes_envio": pend["n"],
        "ultimos": ultimos,
    }
