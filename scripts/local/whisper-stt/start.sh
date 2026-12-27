#!/usr/bin/env bash
set -euo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
RUNTIME="${WHISPER_STT_RUNTIME_DIR:-$HOME/.local/share/airi-local/whisper-stt}"
export WHISPER_STT_RUNTIME_DIR="$RUNTIME"
export WHISPER_STT_MODEL_PATH="${WHISPER_STT_MODEL_PATH:-$RUNTIME/models/large-v3-turbo}"
export WHISPER_STT_MODEL_ID="${WHISPER_STT_MODEL_ID:-large-v3-turbo}"
export WHISPER_STT_LANGUAGE="${WHISPER_STT_LANGUAGE:-pt}"
export WHISPER_STT_HOST="${WHISPER_STT_HOST:-127.0.0.1}"
export WHISPER_STT_PORT="${WHISPER_STT_PORT:-8000}"
export WHISPER_STT_DEVICE="${WHISPER_STT_DEVICE:-cuda}"
export WHISPER_STT_COMPUTE_TYPE="${WHISPER_STT_COMPUTE_TYPE:-int8_float16}"
export PYTHONUNBUFFERED=1

NVIDIA_LIBS="$(find "$RUNTIME/venv/lib" -path '*/nvidia/*/lib' -type d 2>/dev/null | paste -sd: - || true)"
if [ -n "$NVIDIA_LIBS" ]; then
  export LD_LIBRARY_PATH="$NVIDIA_LIBS${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi

exec "$RUNTIME/venv/bin/python" "$REPO/scripts/local/whisper-stt/server.py" "$@"
