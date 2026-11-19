"""Acesso ao Postgres sempre "como o usuário".

Cada transação troca para a role `authenticated` e injeta as claims do JWT,
exatamente como o PostgREST faz. Assim `auth.uid()` funciona e as políticas
RLS valem também para o backend — ele não tem como ler dados de outro usuário.
"""

import json
from collections.abc import Iterator
from contextlib import contextmanager
from functools import lru_cache
from typing import Any

from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .auth import CurrentUser
from .config import get_settings


@lru_cache
def get_pool() -> ConnectionPool:
    pool = ConnectionPool(
        get_settings().database_url,
        min_size=1,
        max_size=10,
        kwargs={"row_factory": dict_row, "autocommit": False},
        open=False,
    )
    pool.open(wait=True, timeout=10)
    return pool


class Db:
    """Envoltório fino sobre a conexão, com helpers que devolvem dicts."""

    def __init__(self, conn: Connection[dict[str, Any]]):
        self.conn = conn

    def all(self, sql: str, params: Any = None) -> list[dict[str, Any]]:
        return self.conn.execute(sql, params).fetchall()

    def one(self, sql: str, params: Any = None) -> dict[str, Any] | None:
        return self.conn.execute(sql, params).fetchone()

    def exec(self, sql: str, params: Any = None) -> int:
        return self.conn.execute(sql, params).rowcount


@contextmanager
def user_tx(user: CurrentUser) -> Iterator[Db]:
    """Abre uma transação com RLS aplicada para `user`."""
    with get_pool().connection() as conn, conn.transaction():
        conn.execute(
            "select set_config('role', 'authenticated', true),"
            " set_config('request.jwt.claims', %s, true)",
            [json.dumps(user.claims)],
        )
        yield Db(conn)
