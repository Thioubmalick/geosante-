from fastapi import APIRouter

from app.api.routes import analysis, facilities, health, zones

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(facilities.router)
api_router.include_router(zones.router)
api_router.include_router(analysis.router)
