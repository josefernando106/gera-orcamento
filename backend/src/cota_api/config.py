from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Conexão direta ao Postgres. Toda consulta roda com role `authenticated`
    # e as claims do usuário, então as políticas RLS sempre se aplicam.
    database_url: str
    supabase_url: str
    # Chave pública (publishable/anon). Usada só para chamar o Storage em nome do usuário.
    supabase_publishable_key: str
    # WhatsApp via Orkesio (opcional: sem isso a tela de WhatsApp mostra "não configurado").
    # Ex.: https://seu-subdominio.orkesio.dev — a chave fica só no servidor.
    orkesio_url: str = ""
    # Chave de administrador da conta: cria e localiza o número de cada usuário.
    orkesio_admin_token: str = ""
    # Modo de teste (servidor de demonstração, sem chave de administrador):
    # todos os usuários usam o mesmo número, identificado pelo token e inboxid abaixo.
    orkesio_modo_teste: bool = False
    orkesio_token: str = ""
    orkesio_inbox_id: str = ""
    cors_origins: str = "http://127.0.0.1:3010,http://localhost:3010"

    @property
    def orkesio_configured(self) -> bool:
        if self.orkesio_modo_teste:
            return bool(self.orkesio_url and self.orkesio_token and self.orkesio_inbox_id)
        return bool(self.orkesio_url and self.orkesio_admin_token)

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def jwks_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"

    @property
    def jwt_issuer(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
