"""Silicon Atlas - FastAPI app.

Serves the Three.js frontend and exposes two small AI endpoints:
  POST /api/narrate  -> explain the current zoom level
  POST /api/ask      -> answer a free-form question about the current level

Both proxy to a local OpenAI-compatible model (default: Basalt/llama.cpp on :8080).
"""
from __future__ import annotations

import contextlib
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config, levels, llm

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    # One shared client for the whole app lifetime.
    app.state.http = httpx.AsyncClient(timeout=config.LLM_TIMEOUT)
    try:
        yield
    finally:
        await app.state.http.aclose()


app = FastAPI(title="Silicon Atlas", lifespan=lifespan)


class NarrateRequest(BaseModel):
    level_id: str = Field(..., description="One of the level ids from /api/levels")
    depth: str = Field("simple", description="'simple' or 'deep'")


class AskRequest(BaseModel):
    level_id: str
    question: str = Field(..., min_length=1, max_length=1000)
    depth: str = "simple"


@app.get("/api/levels")
async def api_levels():
    """Return the ordered list of zoom levels (id + name) for the UI."""
    return {"levels": [{"id": l["id"], "name": l["name"]} for l in levels.LEVELS]}


@app.get("/api/health")
async def api_health():
    return await llm.health(app.state.http)


@app.post("/api/narrate")
async def api_narrate(req: NarrateRequest):
    if req.level_id not in levels.LEVEL_BY_ID:
        raise HTTPException(status_code=400, detail=f"unknown level_id: {req.level_id}")
    messages = levels.narrate_messages(req.level_id, req.depth)
    try:
        text = await llm.chat(
            app.state.http,
            messages,
            max_tokens=config.NARRATE_MAX_TOKENS,
            temperature=config.NARRATE_TEMPERATURE,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Could not reach the local model at {config.LLM_BASE_URL}: {exc}",
        ) from exc
    return {"level_id": req.level_id, "depth": req.depth, "text": text}


@app.post("/api/ask")
async def api_ask(req: AskRequest):
    if req.level_id not in levels.LEVEL_BY_ID:
        raise HTTPException(status_code=400, detail=f"unknown level_id: {req.level_id}")
    messages = levels.ask_messages(req.level_id, req.depth, req.question)
    try:
        text = await llm.chat(
            app.state.http,
            messages,
            max_tokens=config.ASK_MAX_TOKENS,
            temperature=config.ASK_TEMPERATURE,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Could not reach the local model at {config.LLM_BASE_URL}: {exc}",
        ) from exc
    return {"level_id": req.level_id, "answer": text}


# ---- Static frontend -------------------------------------------------------
# API routes above are registered first so they win; the mount catches the rest.
app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="127.0.0.1", port=8010, reload=False)