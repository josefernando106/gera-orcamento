import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routers import clients, industries, products, profile, quotes, whatsapp

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Gerar Orçamento API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["Content-Disposition"],
)

app.include_router(profile.router)
app.include_router(industries.router)
app.include_router(clients.router)
app.include_router(products.router)
app.include_router(quotes.router)
app.include_router(whatsapp.router)


@app.get("/health", tags=["infra"])
def health() -> dict[str, str]:
    return {"status": "ok"}
