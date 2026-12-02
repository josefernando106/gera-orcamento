"""Entrypoint para a Vercel: expõe o app FastAPI do pacote em src/cota_api.

Na Vercel (Services), o backend recebe o caminho original da requisição, com o
prefixo `/api` (ex.: `/api/quotes`). Montamos a API sob `/api` para o Starlette
remover o prefixo antes de chegar às rotas. Localmente use `cota_api.main:app`.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

from fastapi import FastAPI  # noqa: E402

from cota_api.main import app as api  # noqa: E402

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/api", api)
