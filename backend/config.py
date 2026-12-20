"""Configuration for the Silicon Atlas backend.

Everything is read from environment variables (with sensible local defaults)
so the same code runs against any OpenAI-compatible server. By default it points
at the local Basalt / llama.cpp server on port 8080.

Local servers (Basalt / llama.cpp) do not require authentication, so no
credential handling is done here on purpose.
"""
import os

from dotenv import load_dotenv

# Load a .env file if one exists (next to the project root / cwd).
load_dotenv()

# OpenAI-compatible base URL (note the /v1 suffix).
LLM_BASE_URL: str = os.getenv("LLM_BASE_URL", "http://127.0.0.1:8080/v1")

# Model id as advertised by the server (see GET {base}/models).
LLM_MODEL: str = os.getenv("LLM_MODEL", "qwen4")

# Request timeout in seconds (local models can be slow on first token).
LLM_TIMEOUT: float = float(os.getenv("LLM_TIMEOUT", "180"))

# Sampling defaults.
NARRATE_TEMPERATURE: float = float(os.getenv("NARRATE_TEMPERATURE", "0.8"))
ASK_TEMPERATURE: float = float(os.getenv("ASK_TEMPERATURE", "0.5"))
NARRATE_MAX_TOKENS: int = int(os.getenv("NARRATE_MAX_TOKENS", "320"))
ASK_MAX_TOKENS: int = int(os.getenv("ASK_MAX_TOKENS", "420"))