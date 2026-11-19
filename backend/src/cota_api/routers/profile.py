from fastapi import APIRouter, HTTPException
from psycopg import errors

from ..auth import User
from ..db import user_tx
from ..schemas import Profile, ProfileIn

router = APIRouter(prefix="/me", tags=["perfil"])

_COLS = (
    "id, login, nome, vendedor, empresa_razao_social, empresa_endereco, empresa_cidade,"
    " empresa_uf, empresa_cep, empresa_fone, empresa_email"
)


@router.get("", response_model=Profile)
def get_profile(user: User):
    with user_tx(user) as db:
        row = db.one(f"select {_COLS} from public.profiles where id = auth.uid()")
    if row is None:
        raise HTTPException(404, "Perfil não encontrado.")
    return row


@router.patch("", response_model=Profile)
def update_profile(body: ProfileIn, user: User):
    data = body.model_dump(exclude_unset=True)
    if not data:
        return get_profile(user)
    sets = ", ".join(f"{k} = %({k})s" for k in data)
    try:
        with user_tx(user) as db:
            row = db.one(
                f"update public.profiles set {sets} where id = auth.uid() returning {_COLS}", data
            )
    except errors.UniqueViolation as exc:
        raise HTTPException(409, "Este login já está em uso.") from exc
    if row is None:
        raise HTTPException(404, "Perfil não encontrado.")
    return row
