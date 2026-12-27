#!/usr/bin/env bash
set -euo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
RUNTIME="${KITSUNE_TTS_RUNTIME_DIR:-$HOME/.local/share/airi-local/kitsune-tts}"
export KITSUNE_TTS_RUNTIME_DIR="$RUNTIME"
export KITSUNE_TTS_REPO="${KITSUNE_TTS_REPO:-$RUNTIME/repo}"
export KITSUNE_TTS_CHECKPOINT="${KITSUNE_TTS_CHECKPOINT:-$RUNTIME/weights/nyra-250k.pth}"
export KITSUNE_TTS_CONFIG="${KITSUNE_TTS_CONFIG:-$RUNTIME/weights/config.json}"
export KITSUNE_TTS_HOST="${KITSUNE_TTS_HOST:-127.0.0.1}"
export KITSUNE_TTS_PORT="${KITSUNE_TTS_PORT:-8765}"
export KITSUNE_TTS_DEVICE="${KITSUNE_TTS_DEVICE:-cpu}"
export KITSUNE_TTS_FAST_CPU="${KITSUNE_TTS_FAST_CPU:-1}"
exec "$RUNTIME/venv/bin/python" "$REPO/scripts/local/kitsune-tts/server.py" "$@"
