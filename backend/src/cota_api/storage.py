"""Leitura de imagens do Supabase Storage em nome do usuário (respeita as policies do bucket)."""

import logging
from urllib.parse import quote

import httpx

from .auth import CurrentUser
from .config import get_settings

log = logging.getLogger(__name__)
BUCKET = "imagens"


def download_image(user: CurrentUser, path: str) -> bytes | None:
    settings = get_settings()
    url = f"{settings.supabase_url.rstrip('/')}/storage/v1/object/authenticated/{BUCKET}/{quote(path)}"
    try:
        resp = httpx.get(
            url,
            headers={"Authorization": f"Bearer {user.token}", "apikey": settings.supabase_publishable_key},
            timeout=10,
        )
    except httpx.HTTPError:
        log.warning("Falha ao baixar imagem do storage", exc_info=True)
        return None
    if resp.status_code != 200:
        log.warning("Storage respondeu %s ao baixar imagem", resp.status_code)
        return None
    return resp.content
