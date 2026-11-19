# Gerar Orçamento: API (FastAPI)

Veja o README na raiz do repositório para rodar o projeto inteiro.

```bash
uv sync
uv run uvicorn cota_api.main:app --host 127.0.0.1 --port 8010 --reload
uv run pytest      # testes (os de integração precisam do Supabase local rodando)
uv run ruff check src tests
```

Documentação interativa da API: http://127.0.0.1:8010/docs
