import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError, SQLAlchemyError

logger = logging.getLogger("app.errors")


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [
            {"champ": ".".join(str(p) for p in err["loc"] if p not in ("query", "path")), "message": err["msg"]}
            for err in exc.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": "Paramètres invalides", "errors": errors})

    @app.exception_handler(OperationalError)
    async def db_unavailable(_: Request, exc: OperationalError) -> JSONResponse:
        logger.error("Base de données indisponible : %s", exc.__class__.__name__)
        return JSONResponse(status_code=503, content={"detail": "Base de données momentanément indisponible"})

    @app.exception_handler(SQLAlchemyError)
    async def db_error(_: Request, exc: SQLAlchemyError) -> JSONResponse:
        logger.exception("Erreur base de données")
        return JSONResponse(status_code=500, content={"detail": "Erreur interne du serveur"})

    @app.exception_handler(Exception)
    async def unexpected(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("Erreur inattendue")
        return JSONResponse(status_code=500, content={"detail": "Erreur interne du serveur"})
