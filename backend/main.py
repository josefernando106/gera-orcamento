"""Entrypoint para a Vercel: expõe o app FastAPI do pacote em src/cota_api."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

from cota_api.main import app  # noqa: E402, F401
