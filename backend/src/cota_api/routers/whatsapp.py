"""WhatsApp via Orkesio (https://orkesio.com/docs/).

O app nunca fala com a Orkesio direto do navegador: os tokens ficam só
aqui no servidor, e cada usuário conecta o próprio número (QR code). O frontend consulta estas rotas (com polling) para listar conversas,
ler/enviar mensagens e relacionar o número de cada conversa a um cliente cadastrado.
"""

from decimal import Decimal
from typing import Any
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field

from ..auth import CurrentUser, User
from ..config import get_settings
from ..db import Db, user_tx
from .quotes import _load_quote

router = APIRouter(prefix="/whatsapp", tags=["whatsapp"])


# ---------------------------------------------------------------------------
# Cliente HTTP da Orkesio
# ---------------------------------------------------------------------------
def _upstream_error(r: httpx.Response) -> str:
    try:
        body = r.json()
        msg = body.get("message") or body.get("error") or ""
        if isinstance(msg, dict):
            msg = msg.get("message", "")
    except ValueError:
        msg = ""
    return str(msg)


def _request(method: str, path: str, headers: dict, *, params: dict | None = None, json: dict | None = None) -> Any:
    s = get_settings()
    if not s.orkesio_configured:
        raise HTTPException(503, "O WhatsApp não está disponível. Fale com o suporte.")
    try:
        r = httpx.request(method, s.orkesio_url.rstrip("/") + path, params=params, json=json, headers=headers, timeout=30)
    except httpx.HTTPError as exc:
        raise HTTPException(502, "Não foi possível falar com o WhatsApp. Tente de novo.") from exc
    if r.status_code == 503:
        raise HTTPException(503, "Seu WhatsApp está desconectado. Conecte novamente.")
    if r.status_code == 429:
        if "inbox_limit_reached" in r.text:
            raise HTTPException(409, "O limite de números de WhatsApp do plano foi atingido. Fale com o suporte.")
        raise HTTPException(429, "Muitas requisições ao WhatsApp. Tente de novo em instantes.")
    if r.status_code >= 400:
        # Nunca repassa 401/403 da Orkesio: o frontend trata 401 como "sessão expirada".
        detail = _upstream_error(r) or f"Erro {r.status_code}"
        raise HTTPException(502 if r.status_code in (401, 403) else 400, f"WhatsApp: {detail}")
    return r.json() if r.content else {}


# ---------------------------------------------------------------------------
# Um número (inbox) por usuário
# ---------------------------------------------------------------------------
# O dono de cada inbox fica gravado na própria Orkesio (`admin_field_01` = id do usuário).
# Assim o banco não guarda tokens e ninguém consegue apontar para o número de outra pessoa.
_inboxes: dict[str, dict[str, str]] = {}  # cache por processo: id do usuário -> credenciais


def _admin() -> dict[str, str]:
    return {"admintoken": get_settings().orkesio_admin_token}


def _find_inbox(user_id: str) -> dict[str, str] | None:
    s = get_settings()
    if s.orkesio_modo_teste:
        return {"token": s.orkesio_token, "inboxid": s.orkesio_inbox_id}
    if user_id in _inboxes:
        return _inboxes[user_id]
    for inbox in _request("GET", "/inbox/all", _admin()).get("inboxes", []):
        if inbox.get("admin_field_01") == user_id:
            _inboxes[user_id] = {"token": inbox["token"], "inboxid": inbox["id"]}
            return _inboxes[user_id]
    return None


def _create_inbox(user_id: str) -> dict[str, str]:
    body = {"name": f"gera-orcamento-{user_id}", "system_name": "Gera Orçamento", "admin_field_01": user_id}
    inbox = _request("POST", "/inbox/create", _admin(), json=body)
    _inboxes[user_id] = {"token": inbox["token"], "inboxid": inbox["id"]}
    return _inboxes[user_id]


def _call(user: CurrentUser, method: str, path: str, *, params: dict | None = None, json: dict | None = None) -> Any:
    """Chamada feita sempre com as credenciais do número do próprio usuário."""
    headers = _find_inbox(user.id)
    if headers is None:
        raise HTTPException(409, "Conecte seu WhatsApp para continuar.")
    try:
        return _request(method, path, headers, params=params, json=json)
    except HTTPException as exc:
        if exc.status_code == 502:  # inbox apagada ou token trocado: procura de novo na próxima
            _inboxes.pop(user.id, None)
        raise


# ---------------------------------------------------------------------------
# Números
# ---------------------------------------------------------------------------
def _digits(s: str) -> str:
    return "".join(ch for ch in s if ch.isdigit())


def to_wa_number(value: str) -> str:
    """Telefone do cadastro -> formato da Orkesio (DDI + DDD + número, só dígitos).

    Ids de conversa (`...@s.whatsapp.net`, `@lid`, `@g.us`) são repassados como estão.
    """
    if "@" in value:
        return value
    d = _digits(value)
    if len(d) in (10, 11):  # sem DDI: assume Brasil
        d = "55" + d
    return d


def _chat_phone(chat: dict) -> str | None:
    lead = chat.get("lead") or {}
    if lead.get("phone"):
        return _digits(str(lead["phone"])) or None
    cid = str(chat.get("id", ""))
    if cid.endswith("@s.whatsapp.net"):
        return _digits(cid.split("@")[0]) or None
    return None


# ---------------------------------------------------------------------------
# Modelos de resposta (simplificados para o frontend)
# ---------------------------------------------------------------------------
class ChatClient(BaseModel):
    id: UUID
    nome: str


class Chat(BaseModel):
    id: str
    nome: str
    telefone: str | None
    nao_lidas: int
    ultima_mensagem: str | None
    ultima_em: str | None
    ultima_direcao: str | None
    client: ChatClient | None


class Message(BaseModel):
    id: str
    direcao: str
    texto: str
    tipo: str
    em: str | None
    status: str | None


class SendIn(BaseModel):
    to: str = Field(min_length=3, max_length=100)
    text: str = Field(min_length=1, max_length=4000)


class SendQuoteIn(BaseModel):
    to: str = Field(min_length=3, max_length=100)
    quote_id: UUID


def _message(m: dict) -> dict:
    tipo = m.get("type") or "text"
    texto = m.get("text") or ""
    if not texto and tipo != "text":
        texto = f"[{tipo}]"
    return {
        "id": str(m.get("id", "")),
        "direcao": m.get("direction") or "in",
        "texto": texto,
        "tipo": tipo,
        "em": m.get("sent_at"),
        "status": m.get("status"),
    }


# ---------------------------------------------------------------------------
# Rotas
# ---------------------------------------------------------------------------
class Connection(BaseModel):
    configured: bool
    status: str = "disconnected"  # disconnected | connecting | connected
    qr_code: str | None = None
    numero: str | None = None


def _connection(inbox: dict) -> Connection:
    status = inbox.get("status")
    if status not in ("connecting", "connected"):
        status = "disconnected"
    return Connection(
        configured=True,
        status=status,
        qr_code=inbox.get("qr_code") if status == "connecting" else None,
        numero=inbox.get("phone") if status == "connected" else None,
    )


@router.get("/status", response_model=Connection)
def status(user: User):
    if not get_settings().orkesio_configured:
        return Connection(configured=False)
    if _find_inbox(user.id) is None:
        return Connection(configured=True)
    return _connection(_call(user, "GET", "/inbox/status"))


@router.post("/connect", response_model=Connection)
def connect(user: User):
    """Cria o número do usuário na primeira vez e devolve o QR code para escanear."""
    if _find_inbox(user.id) is None:
        _create_inbox(user.id)
    inbox = _call(user, "GET", "/inbox/status")
    if inbox.get("status") not in ("connecting", "connected"):
        inbox = _call(user, "POST", "/inbox/connect", json={})
    return _connection(inbox)


@router.post("/disconnect", response_model=Connection)
def disconnect(user: User):
    _call(user, "POST", "/inbox/disconnect")
    return Connection(configured=True)


@router.get("/chats", response_model=list[Chat])
def list_chats(
    user: User,
    search: str | None = None,
    unread: bool = False,
    limit: int = Query(50, ge=1, le=100),
):
    params: dict[str, Any] = {"type": "direct", "limit": limit}
    if search and search.strip():
        params["search"] = search.strip()
    if unread:
        params["unread"] = "true"
    chats = _call(user, "GET", "/chats", params=params).get("chats", [])

    with user_tx(user) as db:
        rows = db.all(
            "select p.client_id, p.digitos, c.nome from public.client_phones p"
            " join public.clients c on c.id = p.client_id where length(p.digitos) >= 8"
            " order by p.principal desc, c.nome"
        )
        # Nomes salvos na tela de Contatos (o editado vale mais que o da agenda).
        salvos = db.all(
            "select numero, coalesce(nome_editado, nome) as nome from public.whatsapp_contacts"
            " where not excluido and coalesce(nome_editado, nome) is not null"
        )
    nomes = {r["numero"][-8:]: r["nome"] for r in salvos if len(r["numero"]) >= 8}
    by_tail: dict[str, dict] = {}
    for r in rows:
        by_tail.setdefault(r["digitos"][-8:], {"id": r["client_id"], "nome": r["nome"]})

    out = []
    for c in chats:
        phone = _chat_phone(c)
        salvo = nomes.get(phone[-8:]) if phone and len(phone) >= 8 else None
        nome = salvo or c.get("name") or c.get("contact_name") or c.get("push_name") or phone or str(c.get("id"))
        out.append(
            {
                "id": c["id"],
                "nome": nome,
                "telefone": phone,
                "nao_lidas": c.get("unread_count") or 0,
                "ultima_mensagem": c.get("last_message_preview"),
                "ultima_em": c.get("last_message_at"),
                "ultima_direcao": c.get("last_message_direction"),
                "client": by_tail.get(phone[-8:]) if phone and len(phone) >= 8 else None,
            }
        )
    return out


@router.get("/chats/{chat_id}/messages", response_model=list[Message])
def list_messages(chat_id: str, user: User, limit: int = Query(50, ge=1, le=200)):
    data = _call(user, "GET", "/messages", params={"chat_id": chat_id, "limit": limit, "category": "conversation"})
    # A Orkesio devolve da mais nova para a mais antiga; a tela mostra em ordem cronológica.
    return [_message(m) for m in reversed(data.get("messages", []))]


@router.post("/messages", response_model=Message, status_code=201)
def send_message(body: SendIn, user: User):
    data = _call(user, "POST", "/messages", json={"to": to_wa_number(body.to), "type": "text", "text": body.text})
    return _message(data)


def _brl(v: Decimal) -> str:
    return "R$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _qtd(v: Decimal) -> str:
    s = f"{v:f}"
    return s.rstrip("0").rstrip(".") if "." in s else s


def quote_text(q: dict) -> str:
    """Resumo do orçamento em texto, para enviar no chat (negrito do WhatsApp: *texto*)."""
    lines = [f"*Orçamento nº {q['numero']}* · {q['industria_nome']}", f"Cliente: {q['cliente_nome']}", ""]
    for i in q["items"]:
        lines.append(f"• {i['descricao']} ({i['emb_label']}) — {_qtd(i['quantidade'])} × {_brl(i['preco'])} = {_brl(i['total'])}")
    lines.append("")
    if q["desconto_total"]:
        lines.append(f"Desconto: -{_brl(q['desconto_total'])}")
    if q["frete"]:
        lines.append(f"Frete: {_brl(q['frete'])}")
    lines.append(f"*Total: {_brl(q['total'])}*")
    if q.get("condicao_pagamento"):
        lines.append(f"Pagamento: {q['condicao_pagamento']}")
    return "\n".join(lines)


@router.post("/send-quote", response_model=Message, status_code=201)
def send_quote(body: SendQuoteIn, user: User):
    """Envia o resumo do orçamento no chat e marca o orçamento como enviado."""
    with user_tx(user) as db:
        quote = _load_quote(db, body.quote_id)
    if quote is None:
        raise HTTPException(404, "Orçamento não encontrado.")
    if not quote["items"]:
        raise HTTPException(400, "O orçamento não tem itens.")
    data = _call(user, "POST", "/messages", json={"to": to_wa_number(body.to), "type": "text", "text": quote_text(quote)})
    with user_tx(user) as db:
        db.exec("update public.quotes set status = 'enviado' where id = %s and status = 'rascunho'", [body.quote_id])
    return _message(data)


# ---------------------------------------------------------------------------
# Agenda de contatos
# ---------------------------------------------------------------------------
class ContactClient(BaseModel):
    id: UUID
    nome: str


class Contact(BaseModel):
    numero: str
    nome: str | None
    observacao: str | None
    clientes: list[ContactClient]


class ContactList(BaseModel):
    total: int
    contatos: list[Contact]


class ContactIn(BaseModel):
    nome: str = Field(default="", max_length=300)
    observacao: str = Field(default="", max_length=2000)
    client_ids: list[UUID] = Field(default_factory=list, max_length=50)


class SyncResult(BaseModel):
    salvos: int


# Telefone de cliente que é o mesmo do contato (casa pelos 8 últimos dígitos).
_MESMO_NUMERO = "length(p.digitos) >= 8 and right(p.digitos, 8) = right(%(numero)s, 8)"


@router.get("/contacts", response_model=ContactList)
def list_contacts(user: User, search: str = Query("", max_length=100), limit: int = Query(200, ge=1, le=1000)):
    """Contatos já salvos no banco (funciona mesmo com o WhatsApp desconectado)."""
    where, params = "not w.excluido", {"limit": limit}
    if termo := search.strip():
        cond = "coalesce(w.nome_editado, w.nome) ilike %(nome)s"
        params["nome"] = f"%{termo}%"
        if digitos := _digits(termo):
            cond += " or w.numero like %(numero)s"
            params["numero"] = f"%{digitos}%"
        where += f" and ({cond})"
    with user_tx(user) as db:
        total = db.one(f"select count(*) as n from public.whatsapp_contacts w where {where}", params)
        rows = db.all(
            "select w.numero, coalesce(w.nome_editado, w.nome) as nome, w.observacao,"
            " coalesce((select json_agg(json_build_object('id', c.id, 'nome', c.nome) order by c.nome)"
            "   from public.clients c where exists (select 1 from public.client_phones p"
            "     where p.client_id = c.id and length(p.digitos) >= 8"
            "     and right(p.digitos, 8) = right(w.numero, 8))), '[]'::json) as clientes"
            f" from public.whatsapp_contacts w where {where}"
            " order by coalesce(w.nome_editado, w.nome) nulls last, w.numero limit %(limit)s",
            params,
        )
    return {"total": total["n"] if total else 0, "contatos": rows}


def _fone_local(numero: str) -> str:
    """5567999990006 -> (67) 99999-0006, o formato usado no cadastro de clientes."""
    if numero.startswith("55") and len(numero) in (12, 13):
        ddd, resto = numero[2:4], numero[4:]
        return f"({ddd}) {resto[:-4]}-{resto[-4:]}"
    return f"+{numero}"


def _link_clients(db: Db, numero: str, client_ids: set[UUID]) -> None:
    """Deixa o número como telefone exatamente dos clientes escolhidos."""
    params = {"numero": numero}
    atuais = {r["client_id"] for r in db.all(f"select p.client_id from public.client_phones p where {_MESMO_NUMERO}", params)}
    for client_id in client_ids - atuais:
        if db.one("select 1 from public.clients where id = %s", [client_id]) is None:
            raise HTTPException(404, "Cliente não encontrado.")
        db.exec(
            "insert into public.client_phones (client_id, numero, principal) values (%(id)s, %(fone)s,"
            " not exists (select 1 from public.client_phones where client_id = %(id)s and principal))",
            {"id": client_id, "fone": _fone_local(numero)},
        )
    for client_id in atuais - client_ids:
        db.exec(
            f"delete from public.client_phones p where p.client_id = %(id)s and {_MESMO_NUMERO}",
            {**params, "id": client_id},
        )
    # O cadastro do cliente (e o PDF) espelham o telefone principal.
    for client_id in atuais ^ client_ids:
        db.exec(
            "update public.client_phones set principal = true where id = (select id from public.client_phones"
            " where client_id = %(id)s order by created_at limit 1) and not exists"
            " (select 1 from public.client_phones where client_id = %(id)s and principal)",
            {"id": client_id},
        )
        db.exec(
            "update public.clients set telefone = (select numero from public.client_phones"
            " where client_id = %(id)s and principal) where id = %(id)s",
            {"id": client_id},
        )


def _update_contact(db: Db, numero: str, body: ContactIn) -> None:
    n = db.exec(
        # nome_editado só é preenchido quando difere da agenda, para a sincronização não desfazer a troca.
        "update public.whatsapp_contacts set nome_editado = nullif(nullif(%s, ''), coalesce(nome, '')),"
        " observacao = nullif(%s, ''), updated_at = now() where numero = %s and not excluido",
        [body.nome.strip(), body.observacao.strip(), numero],
    )
    if n == 0:
        raise HTTPException(404, "Contato não encontrado.")
    _link_clients(db, numero, set(body.client_ids))


@router.put("/contacts/{numero}", status_code=204)
def update_contact(numero: str, body: ContactIn, user: User):
    with user_tx(user) as db:
        _update_contact(db, numero, body)
    return Response(status_code=204)


@router.delete("/contacts/{numero}", status_code=204)
def delete_contact(numero: str, user: User):
    """Só oculta: assim a próxima sincronização da agenda não traz o contato de volta."""
    with user_tx(user) as db:
        n = db.exec("update public.whatsapp_contacts set excluido = true where numero = %s", [numero])
    if n == 0:
        raise HTTPException(404, "Contato não encontrado.")
    return Response(status_code=204)


def _address_book(user: CurrentUser) -> dict[str, str | None]:
    """Agenda inteira do celular: número -> nome."""
    out: dict[str, str | None] = {}
    params: dict[str, Any] = {"scope": "address_book", "limit": 1000}
    for _ in range(50):  # trava de segurança: até 50 mil contatos
        data = _call(user, "GET", "/contacts/list", params=params)
        for c in data.get("contacts", []):
            numero, _, dominio = str(c.get("id", "")).partition("@")
            if dominio == "s.whatsapp.net" and numero.isdigit():
                out[numero] = c.get("name") or c.get("first_name")
        if not data.get("next_cursor"):
            break
        params["cursor"] = data["next_cursor"]
    return out


@router.post("/contacts/sync", response_model=SyncResult)
def sync_contacts(user: User):
    """Copia a agenda do WhatsApp para o banco. Repetir só atualiza os nomes."""
    agenda = _address_book(user)
    if agenda:
        with user_tx(user) as db, db.conn.cursor() as cur:
            cur.executemany(
                "insert into public.whatsapp_contacts (numero, nome) values (%s, %s)"
                " on conflict (owner_id, numero) do update"
                " set nome = coalesce(excluded.nome, whatsapp_contacts.nome), updated_at = now()",
                list(agenda.items()),
            )
    return SyncResult(salvos=len(agenda))
