import logging
from contextlib import asynccontextmanager
from pathlib import Path

import urllib.parse

import structlog
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import auth as auth_mod
from .auth import AuthState, probe
from .config import settings
from .db import engine, session
from .models import Base
from .parsers.categorize_engine import apply_rules_to_all
from .parsers.seed_rules import migrate_seed_rules, seed_default_rules
from .routes import api, app as app_routes, ask, wealth

structlog.configure(
    wrapper_class=structlog.make_filtering_bound_logger(getattr(logging, settings().log_level.upper(), logging.INFO)),
    processors=[
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.JSONRenderer(),
    ],
)
log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine().begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with session() as s:
        n = await seed_default_rules(s)
        if n:
            log.info("seeded_rules", n=n)
        if await migrate_seed_rules(s):
            updated, skipped = await apply_rules_to_all(s)
            await s.commit()
            log.info("seed_migrated", updated=updated, skipped_overrides=skipped)
    log.info("ofin_started")
    yield
    await auth_mod.aclose()


app = FastAPI(title="ofin", version="0.2.0", lifespan=lifespan)


_PRIVATE_OPEN_PATHS = ("/healthz", "/login", "/logout")
_PUBLIC_PREFIXES = ("/static/", "/assets/")


@app.middleware("http")
async def private_guard(request: Request, call_next):
    if settings().private:
        path = request.url.path
        if not (path in _PRIVATE_OPEN_PATHS or path.startswith(_PUBLIC_PREFIXES)):
            auth = getattr(request.state, "auth", None)
            if not (auth and auth.authed):
                cfg = settings()
                target = f"https://{cfg.forwarded_host}{request.url.path}"
                if request.url.query:
                    target += "?" + request.url.query
                url = f"{cfg.auth_portal}/?rd={urllib.parse.quote(target, safe='')}"
                return RedirectResponse(url, status_code=302)
    return await call_next(request)


@app.middleware("http")
async def read_only_guard(request: Request, call_next):
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and not request.url.path.startswith("/webhook"):
        origin = request.headers.get("origin")
        if origin and urllib.parse.urlsplit(origin).netloc not in {settings().forwarded_host, request.headers.get("host")}:
            return JSONResponse({"error": "cross_origin"}, status_code=403)
    if settings().read_only and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        auth = getattr(request.state, "auth", None)
        if not (auth and auth.authed):
            return JSONResponse(
                {"error": "read_only", "detail": "mutations require authentication on this instance"},
                status_code=403,
            )
    return await call_next(request)


@app.middleware("http")
async def auth_probe_mw(request: Request, call_next):
    if request.url.path in ("/healthz", "/readonly") or request.url.path.startswith(_PUBLIC_PREFIXES):
        request.state.auth = AuthState()
    else:
        cookie = request.headers.get("cookie", "")
        request.state.auth = await probe(cookie)
    return await call_next(request)


STATIC = Path(__file__).resolve().parent / "static"
app.mount("/static", StaticFiles(directory=str(STATIC)), name="static")
ASSETS = Path(__file__).resolve().parent / "webdist" / "assets"
if ASSETS.is_dir():
    app.mount("/assets", StaticFiles(directory=str(ASSETS)), name="assets")

app.include_router(app_routes.router)
app.include_router(api.router)
app.include_router(wealth.router)
app.include_router(ask.router)


@app.get("/readonly")
async def readonly_state() -> dict:
    return {"read_only": settings().read_only}


@app.get("/login")
async def login(request: Request, rd: str | None = None):
    cfg = settings()
    target = rd or str(request.headers.get("referer") or f"https://{cfg.forwarded_host}/")
    parts = urllib.parse.urlsplit(target)
    if parts.scheme != "https" or parts.netloc != cfg.forwarded_host:
        target = f"https://{cfg.forwarded_host}/"
    url = f"{cfg.auth_portal}/?rd={urllib.parse.quote(target, safe='')}"
    return RedirectResponse(url, status_code=302)


@app.get("/logout")
async def logout(request: Request):
    cfg = settings()
    url = f"{cfg.auth_portal}/logout?rd=https%3A%2F%2F{cfg.forwarded_host}%2F"
    return RedirectResponse(url, status_code=302)


@app.get("/whoami")
async def whoami(request: Request) -> dict:
    a = request.state.auth
    return {"authed": a.authed, "user": a.user, "name": a.name, "email": a.email}


@app.get("/healthz")
async def healthz() -> dict:
    return {"ok": True}
