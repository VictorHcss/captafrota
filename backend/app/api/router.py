from fastapi import APIRouter

from app.api.v1 import analytics, auth, companies, leads, pipelines, stations, users

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(stations.router)
api_router.include_router(companies.router)
api_router.include_router(leads.router)
api_router.include_router(pipelines.router)
api_router.include_router(analytics.router)
