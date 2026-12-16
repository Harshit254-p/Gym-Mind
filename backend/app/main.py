import asyncio, logging
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from app.config import settings
from app.database.mongodb import connect_db, close_db
from app.services.job_worker import worker_loop
from app.api.routes import auth, profile, health_data, goals, tracking, ai, analytics, health

logging.basicConfig(level=logging.INFO)
@asynccontextmanager
async def lifespan(app: FastAPI):
    connect_db()
    stop=asyncio.Event(); worker=asyncio.create_task(worker_loop(stop))
    app.state.ai_worker=worker; app.state.worker_stop=stop
    yield
    stop.set(); worker.cancel()
    try: await worker
    except asyncio.CancelledError: pass
    close_db()

app=FastAPI(title=settings.app_name,version="1.0.0",description="GymMind fitness platform API",lifespan=lifespan)
app.add_middleware(CORSMiddleware,allow_origins=settings.cors_origin_list,allow_credentials=True,allow_methods=["*"],allow_headers=["*"])
@app.middleware("http")
async def basic_rate_limit(request:Request,call_next):
    # Per-process IP limiter. Use a shared Redis limiter for multi-instance production.
    import time
    now=time.time(); bucket=getattr(app.state,"rate_bucket",{})
    ip=request.client.host if request.client else "unknown"; hits=[t for t in bucket.get(ip,[]) if now-t<60]
    if len(hits)>=settings.rate_limit_per_minute: return JSONResponse(status_code=429,content={"detail":"Rate limit exceeded"})
    hits.append(now); bucket[ip]=hits; app.state.rate_bucket=bucket
    return await call_next(request)
@app.exception_handler(Exception)
async def unhandled(request:Request,exc:Exception):
    logging.exception("Unhandled API error",exc_info=exc)
    return JSONResponse(status_code=500,content={"detail":"Internal server error"})
app.include_router(health.router)
for r in [auth.router,profile.router,health_data.router,goals.router,tracking.router,ai.router,analytics.router]: app.include_router(r,prefix=settings.api_v1_prefix)

frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if frontend_dist.is_dir():
    assets_dir = frontend_dist / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        candidate = (frontend_dist / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(frontend_dist.resolve()):
            return FileResponse(str(candidate))
        return FileResponse(str(frontend_dist / "index.html"))
