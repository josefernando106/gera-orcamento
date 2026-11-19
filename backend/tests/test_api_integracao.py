"""Testes de integração contra o Supabase LOCAL (npx supabase start).

Cria dois usuários descartáveis e verifica que um nunca enxerga nem altera
os dados do outro, mesmo passando pelo backend.
"""

import uuid
from decimal import Decimal

import httpx
import pytest
from fastapi.testclient import TestClient

from cota_api.config import get_settings
from cota_api.db import get_pool
from cota_api.main import app


def _supabase_up() -> bool:
    try:
        s = get_settings()
        return httpx.get(f"{s.supabase_url}/auth/v1/health", headers={"apikey": s.supabase_publishable_key},
                         timeout=2).status_code == 200
    except (httpx.HTTPError, ValueError):
        return False


pytestmark = pytest.mark.skipif(not _supabase_up(), reason="Supabase local não está rodando")


def _new_user() -> dict[str, str]:
    s = get_settings()
    email = f"teste-{uuid.uuid4().hex[:10]}@cota.example"
    r = httpx.post(
        f"{s.supabase_url}/auth/v1/signup",
        headers={"apikey": s.supabase_publishable_key},
        json={"email": email, "password": "senha-de-teste-123"},
        timeout=10,
    )
    r.raise_for_status()
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def api():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def user_a():
    return _new_user()


@pytest.fixture(scope="module")
def user_b():
    return _new_user()


@pytest.fixture(scope="module")
def dados_a(api, user_a):
    ind = api.post("/industries", headers=user_a, json={"razao_social": "Indústria A", "nome_fantasia": "A"}).json()
    cli = api.post("/clients", headers=user_a, json={"nome": "Cliente A"}).json()
    p1 = api.post("/products", headers=user_a, json={
        "industry_id": ind["id"], "codigo": "1501", "descricao": "Água Sanitária 2L",
        "venda_tipo": "embalagem", "emb_tipo": "CX", "unidades_por_emb": 6, "preco": "33.39"}).json()
    p2 = api.post("/products", headers=user_a, json={
        "industry_id": ind["id"], "codigo": "SAC4050", "descricao": "Sacola 40x50",
        "venda_tipo": "peso", "multiplo": "5", "preco": "12.90", "ipi": "10"}).json()
    return {"ind": ind, "cli": cli, "p1": p1, "p2": p2}


def test_sem_token_401(api):
    assert api.get("/industries").status_code == 401
    assert api.get("/industries", headers={"Authorization": "Bearer abc.def.ghi"}).status_code == 401


def test_isolamento_leitura(api, user_b, dados_a):
    assert api.get("/industries", headers=user_b).json() == []
    assert api.get("/clients", headers=user_b).json() == []
    assert api.get(f"/industries/{dados_a['ind']['id']}", headers=user_b).status_code == 404
    r = api.get("/products", headers=user_b, params={"industry_id": dados_a["ind"]["id"]})
    assert r.json()["total"] == 0


def test_isolamento_escrita(api, user_a, user_b, dados_a):
    ind_id = dados_a["ind"]["id"]
    assert api.put(f"/industries/{ind_id}", headers=user_b, json={"razao_social": "hack"}).status_code == 404
    assert api.delete(f"/industries/{ind_id}", headers=user_b).status_code == 404
    assert api.delete(f"/products/{dados_a['p1']['id']}", headers=user_b).status_code == 404
    # B não consegue cadastrar produto no catálogo de A
    r = api.post("/products", headers=user_b, json={
        "industry_id": ind_id, "codigo": "X1", "descricao": "Invasor", "venda_tipo": "embalagem",
        "emb_tipo": "CX", "unidades_por_emb": 1, "preco": "1"})
    assert r.status_code == 422
    # B não consegue montar orçamento com indústria/cliente de A
    r = api.put(f"/quotes/{uuid.uuid4()}", headers=user_b, json={
        "industry_id": ind_id, "client_id": dados_a["cli"]["id"], "items": []})
    assert r.status_code == 422
    # e A continua intacto
    assert api.get(f"/industries/{ind_id}", headers=user_a).json()["razao_social"] == "Indústria A"


def test_codigo_unico_por_industria(api, user_a, dados_a):
    r = api.post("/products", headers=user_a, json={
        "industry_id": dados_a["ind"]["id"], "codigo": "1501", "descricao": "Duplicado",
        "venda_tipo": "embalagem", "emb_tipo": "CX", "unidades_por_emb": 6, "preco": "1"})
    assert r.status_code == 409


def test_orcamento_fluxo_completo(api, user_a, user_b, dados_a):
    qid = str(uuid.uuid4())
    body = {
        "industry_id": dados_a["ind"]["id"], "client_id": dados_a["cli"]["id"],
        "desconto_pct": "10", "frete": "85", "condicao_pagamento": "28 / 35 / 42 dias",
        "observacao": "FRETE CIF", "items": [
            {"product_id": dados_a["p1"]["id"], "quantidade": "30"},
            {"product_id": dados_a["p2"]["id"], "quantidade": "15"},
        ],
    }
    r = api.put(f"/quotes/{qid}", headers=user_a, json=body)
    assert r.status_code == 200, r.text
    q = r.json()
    # 30 × 33,39 = 1.001,70 ; 15 kg × 12,90 = 193,50 (IPI 10% = 19,35)
    assert Decimal(q["subtotal"]) == Decimal("1195.20")
    assert Decimal(q["ipi_total"]) == Decimal("19.35")
    assert Decimal(q["desconto_total"]) == Decimal("119.52")
    assert Decimal(q["total"]) == Decimal("1195.20") + Decimal("19.35") - Decimal("119.52") + Decimal(85)
    assert q["status"] == "rascunho" and q["numero"] >= 1
    assert [i["emb_label"] for i in q["items"]] == ["CX 6", "KG"]

    # Reenviar (sincronização repetida) não duplica nem muda o número
    q2 = api.put(f"/quotes/{qid}", headers=user_a, json=body).json()
    assert q2["numero"] == q["numero"] and len(q2["items"]) == 2

    # Quantidade fora do múltiplo de kg é rejeitada
    bad = {**body, "items": [{"product_id": dados_a["p2"]["id"], "quantidade": "12"}]}
    assert api.put(f"/quotes/{qid}", headers=user_a, json=bad).status_code == 422

    # Último pedido do cliente
    last = api.get(f"/clients/{dados_a['cli']['id']}/last-order", headers=user_a,
                   params={"industry_id": dados_a["ind"]["id"]}).json()
    assert last["quote_id"] == qid and len(last["items"]) == 2
    assert last["items"][0]["codigo"] == "1501" and last["items"][0]["emb_label"] == "CX 6"

    # PDF
    pdf = api.get(f"/quotes/{qid}/pdf", headers=user_a)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    assert api.get(f"/quotes/{qid}/pdf", headers=user_b).status_code == 404

    # Status e dashboard
    assert api.patch(f"/quotes/{qid}/status", headers=user_a, json={"status": "enviado"}).json()["status"] == "enviado"
    assert api.patch(f"/quotes/{qid}/status", headers=user_b, json={"status": "cancelado"}).status_code == 404
    dash = api.get("/dashboard", headers=user_a).json()
    assert dash["orcamentos_mes"] >= 1 and dash["ultimos"][0]["id"] == qid

    # Reenviar um orçamento já emitido não muda a data de emissão
    # (ajuste direto no banco, como superusuário, só para simular um orçamento antigo)
    with get_pool().connection() as conn:
        conn.execute("update public.quotes set emissao = date '2026-01-15' where id = %s", [qid])
        conn.commit()
    re_salvo = api.put(f"/quotes/{qid}", headers=user_a, json={**body, "status": "aprovado"}).json()
    assert re_salvo["emissao"] == "2026-01-15" and re_salvo["status"] == "aprovado"

    # Excluir indústria mantém o orçamento (snapshot)
    assert api.delete(f"/industries/{dados_a['ind']['id']}", headers=user_a).status_code == 204
    kept = api.get(f"/quotes/{qid}", headers=user_a).json()
    assert kept["industry_id"] is None and kept["industria_nome"] == "A"
    assert len(kept["items"]) == 2
