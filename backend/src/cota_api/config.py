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
    cors_origins: str = "http://127.0.0.1:3010,http://localhost:3010"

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
