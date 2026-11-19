from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from psycopg import errors

from ..auth import User
from ..calc import emb_label
from ..db import user_tx
from ..schemas import Product, ProductIn, ProductPage

router = APIRouter(prefix="/products", tags=["produtos"])


def _out(row: dict) -> dict:
    return {**row, "emb_label": emb_label(row["venda_tipo"], row["emb_tipo"], row["unidades_por_emb"])}


@router.get("", response_model=ProductPage)
def list_products(
    user: User,
    industry_id: UUID,
    q: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=500),
):
    where = "where industry_id = %(ind)s"
    params: dict = {"ind": industry_id}
    if q and q.strip():
        where += " and (descricao ilike %(q)s or codigo ilike %(q)s)"
        params["q"] = f"%{q.strip()}%"
    with user_tx(user) as db:
        total_row = db.one(f"select count(*)::int as n from public.products {where}", params)
        rows = db.all(
            f"select * from public.products {where} order by descricao, codigo"
            " limit %(lim)s offset %(off)s",
            {**params, "lim": page_size, "off": (page - 1) * page_size},
        )
    return {
        "items": [_out(r) for r in rows],
        "total": total_row["n"] if total_row else 0,
        "page": page,
        "page_size": page_size,
    }


def _save(user: User, body: ProductIn, product_id: UUID | None) -> dict:
    data = body.model_dump()
    try:
        with user_tx(user) as db:
            if db.one("select 1 from public.industries where id = %s", [body.industry_id]) is None:
                raise HTTPException(422, "Indústria não encontrada.")
            if product_id is None:
                cols = ", ".join(data)
                vals = ", ".join(f"%({k})s" for k in data)
                row = db.one(f"insert into public.products ({cols}) values ({vals}) returning *", data)
            else:
                sets = ", ".join(f"{k} = %({k})s" for k in data)
                row = db.one(
                    f"update public.products set {sets} where id = %(id)s returning *",
                    {**data, "id": product_id},
                )
                if row is None:
                    raise HTTPException(404, "Produto não encontrado.")
    except errors.UniqueViolation as exc:
        raise HTTPException(409, f"Já existe um produto com o código {body.codigo} nesta indústria.") from exc
    assert row is not None
    return _out(row)


@router.post("", response_model=Product, status_code=201)
def create_product(body: ProductIn, user: User):
    return _save(user, body, None)


@router.put("/{product_id}", response_model=Product)
def update_product(product_id: UUID, body: ProductIn, user: User):
    return _save(user, body, product_id)


@router.delete("/{product_id}", status_code=204)
def delete_product(product_id: UUID, user: User):
    with user_tx(user) as db:
        n = db.exec("delete from public.products where id = %s", [product_id])
    if n == 0:
        raise HTTPException(404, "Produto não encontrado.")
    return Response(status_code=204)
