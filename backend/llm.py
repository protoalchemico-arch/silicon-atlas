"""Thin async client for any OpenAI-compatible chat endpoint.

A single shared httpx.AsyncClient is created once (see main.py lifespan) and
passed in, so we reuse connections instead of opening one per request.

Local servers (Basalt / llama.cpp) need no authentication, so none is handled
here. httpx sets the JSON content type automatically from ``json=``.
"""
from __future__ import annotations

import httpx

from . import config


async def chat(
    client: httpx.AsyncClient,
    messages: list[dict],
    max_tokens: int = 320,
    temperature: float = 0.7,
) -> str:
    """Send a chat completion request and return the assistant text."""
    payload = {
        "model": config.LLM_MODEL,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "stream": False,
    }
    url = config.LLM_BASE_URL.rstrip("/") + "/chat/completions"
    resp = await client.post(url, json=payload)
    resp.raise_for_status()
    data = resp.json()
    try:
        return data["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, TypeError):
        # Some servers nest differently; fall back to a raw dump for debugging.
        return str(data)


async def health(client: httpx.AsyncClient) -> dict:
    """Probe the configured server so the UI can show connection status."""
    url = config.LLM_BASE_URL.rstrip("/") + "/models"
    try:
        resp = await client.get(url, timeout=8)
        resp.raise_for_status()
        data = resp.json()
        models = [m.get("id") for m in data.get("data", [])]
        return {
            "ok": True,
            "base_url": config.LLM_BASE_URL,
            "model": config.LLM_MODEL,
            "available_models": models,
            "model_present": config.LLM_MODEL in models,
        }
    except Exception as exc:  # noqa: BLE001 - surface any failure to the UI
        return {
            "ok": False,
            "base_url": config.LLM_BASE_URL,
            "model": config.LLM_MODEL,
            "error": f"{type(exc).__name__}: {exc}",
        }