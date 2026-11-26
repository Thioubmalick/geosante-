from fastapi import APIRouter
from sqlalchemy import text

from app.api.deps import DbSession

router = APIRouter(tags=["Supervision"])


@router.get("/health", summary="État de l'API et de la base")
def health(db: DbSession):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}
