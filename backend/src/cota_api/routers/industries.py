from uuid import UUID

from fastapi import APIRouter, HTTPException, Response

from ..auth import User
from ..db import user_tx
from ..schemas import Industry, IndustryIn

router = APIRouter(prefix="/industries", tags=["indústrias"])

_SELECT = """
select i.*, (select count(*) from public.products p where p.industry_id = i.id)::int as produtos
from public.industries i
"""


@router.get("", response_model=list[Industry])
def list_industries(user: User, q: str | None = None):
    params: dict = {}
    where = ""
    if q and q.strip():
        where = (
            " where i.razao_social ilike %(q)s or i.nome_fantasia ilike %(q)s"
            " or regexp_replace(coalesce(i.cnpj, ''), '\\D', '', 'g') like %(qd)s"
        )
        params = {"q": f"%{q.strip()}%", "qd": f"%{''.join(c for c in q if c.isdigit()) or q.strip()}%"}
    with user_tx(user) as db:
        return db.all(_SELECT + where + " order by coalesce(i.nome_fantasia, i.razao_social)", params)


@router.get("/{industry_id}", response_model=Industry)
def get_industry(industry_id: UUID, user: User):
    with user_tx(user) as db:
        row = db.one(_SELECT + " where i.id = %s", [industry_id])
    if row is None:
        raise HTTPException(404, "Indústria não encontrada.")
    return row


@router.post("", response_model=Industry, status_code=201)
def create_industry(body: IndustryIn, user: User):
    data = body.model_dump()
    cols = ", ".join(data)
    vals = ", ".join(f"%({k})s" for k in data)
    with user_tx(user) as db:
        row = db.one(f"insert into public.industries ({cols}) values ({vals}) returning id", data)
        assert row is not None
        return db.one(_SELECT + " where i.id = %s", [row["id"]])


@router.put("/{industry_id}", response_model=Industry)
def update_industry(industry_id: UUID, body: IndustryIn, user: User):
    data = body.model_dump()
    sets = ", ".join(f"{k} = %({k})s" for k in data)
    with user_tx(user) as db:
        n = db.exec(
            f"update public.industries set {sets} where id = %(id)s", {**data, "id": industry_id}
        )
        if n == 0:
            raise HTTPException(404, "Indústria não encontrada.")
        return db.one(_SELECT + " where i.id = %s", [industry_id])


@router.delete("/{industry_id}", status_code=204)
def delete_industry(industry_id: UUID, user: User):
    # Remove também o catálogo (cascade). Orçamentos ficam com o snapshot.
    with user_tx(user) as db:
        n = db.exec("delete from public.industries where id = %s", [industry_id])
    if n == 0:
        raise HTTPException(404, "Indústria não encontrada.")
    return Response(status_code=204)
