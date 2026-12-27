#!/usr/bin/env python3
"""Local HTTP server for Kitsune-TTS / Nyra-TTS.

The server exposes a small OpenAI-compatible speech API used by the AIRI
``kitsune-tts`` provider:

- ``GET /health``
- ``GET /v1/models``
- ``GET /voices`` and ``GET /v1/voices``
- ``POST /v1/audio/speech`` (``response_format``: ``wav`` or ``pcm``)

The model, repository and Python environment live outside the AIRI checkout so
that weights and virtual environments are never committed.
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import numpy as np


def _json_bytes(payload: Any) -> bytes:
    return json.dumps(payload, ensure_ascii=False).encode("utf-8")


def _float_option(body: dict[str, Any], key: str, default: float) -> float:
    value = body.get(key, default)
    if value is None:
        return default
    try:
        return float(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"'{key}' must be a number") from error


def _clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def _wav_bytes(audio: np.ndarray, sample_rate: int) -> bytes:
    pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(pcm.tobytes())
    return output.getvalue()


class KitsuneServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address: tuple[str, int], synthesizer: Any, *, model_id: str):
        super().__init__(address, KitsuneRequestHandler)
        self.synthesizer = synthesizer
        self.model_id = model_id
        self.inference_lock = threading.Lock()
        self.started_at = int(time.time())
        speakers = synthesizer.list_speakers() or ["nyra"]
        self.voices = [_voice_info(speaker) for speaker in speakers]


def _voice_info(voice_id: str) -> dict[str, Any]:
    labels = {
        "nyra": {"name": "Nyra", "gender": "female"},
    }
    label = labels.get(voice_id, {"name": voice_id.capitalize(), "gender": "female"})
    return {
        "id": voice_id,
        "name": label["name"],
        "description": "Voz Nyra — Kitsune-TTS (pt-BR)" if voice_id == "nyra" else label["name"],
        "gender": label["gender"],
        "language": "pt-BR",
        "languages": [{"code": "pt-BR", "title": "Português (Brasil)"}],
    }


class KitsuneRequestHandler(BaseHTTPRequestHandler):
    server: KitsuneServer
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        sys.stderr.write("%s - %s\n" % (self.address_string(), format % args))

    def _send_headers(self, status: int, content_type: str, length: int) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(length))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def _send_bytes(self, status: int, body: bytes, content_type: str) -> None:
        self._send_headers(status, content_type, len(body))
        self.wfile.write(body)

    def _send_json(self, status: int, payload: Any) -> None:
        self._send_bytes(status, _json_bytes(payload), "application/json; charset=utf-8")

    def do_OPTIONS(self) -> None:
        self._send_headers(204, "text/plain", 0)

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        synthesizer = self.server.synthesizer

        if path in ("/", "/health", "/v1/health"):
            self._send_json(200, {
                "status": "ok",
                "engine": "kitsune-tts",
                "model": self.server.model_id,
                "sample_rate": synthesizer.sample_rate,
                "speakers": [voice["id"] for voice in self.server.voices],
                "voices": self.server.voices,
                "backend": "torch",
                "device": str(getattr(synthesizer, "device", "cpu")),
                "fast_cpu": bool(getattr(synthesizer, "fast_cpu", False)),
            })
            return

        if path in ("/v1/models", "/models"):
            self._send_json(200, {
                "object": "list",
                "data": [{
                    "id": self.server.model_id,
                    "object": "model",
                    "created": self.server.started_at,
                    "owned_by": "local",
                }],
            })
            return

        if path in ("/voices", "/v1/voices"):
            self._send_json(200, {"voices": self.server.voices})
            return

        if path in ("/speakers", "/v1/speakers"):
            self._send_json(200, [voice["id"] for voice in self.server.voices])
            return

        self._send_json(404, {"error": f"Unknown endpoint: {path}"})

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        if path not in ("/v1/audio/speech", "/audio/speech", "/synthesize"):
            self._send_json(404, {"error": f"Unknown endpoint: {path}"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"error": "Invalid Content-Length"})
            return
        if length <= 0 or length > 1024 * 1024:
            self._send_json(400, {"error": "Request body must be a small JSON payload"})
            return

        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(body, dict):
                raise ValueError("JSON body must be an object")
            input_text = str(body.get("input", body.get("text", ""))).strip()
            if not input_text:
                raise ValueError("'input' must not be empty")

            synthesizer = self.server.synthesizer
            speakers = [voice["id"] for voice in self.server.voices]
            voice = str(body.get("voice", body.get("speaker", speakers[0]))).strip().lower()
            if voice not in speakers:
                raise ValueError(f"Unknown voice '{voice}'. Available: {', '.join(speakers)}")

            speed = _float_option(body, "speed", 1.0)
            if speed <= 0:
                raise ValueError("'speed' must be greater than zero")
            length_scale = _float_option(body, "length_scale", 1.0 / speed)
            length_scale = _clamp(length_scale, 0.25, 4.0)
            noise_scale = _clamp(_float_option(body, "noise_scale", 0.667), 0.0, 1.5)
            language = str(body.get("lang", body.get("language", "pt-br"))).strip().lower() or "pt-br"
            response_format = str(body.get("response_format", "wav")).strip().lower() or "wav"
            if response_format not in ("wav", "pcm"):
                raise ValueError("Only 'wav' and 'pcm' response formats are supported")

            with self.server.inference_lock:
                audio = synthesizer.synthesize(
                    input_text,
                    speaker=voice,
                    lang=language,
                    noise_scale=noise_scale,
                    length_scale=length_scale,
                )

            if response_format == "pcm":
                pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
                self._send_bytes(200, pcm.tobytes(), "audio/pcm")
            else:
                self._send_bytes(200, _wav_bytes(audio, synthesizer.sample_rate), "audio/wav")
        except ValueError as error:
            self._send_json(400, {"error": str(error)})
        except Exception as error:
            self.log_error("Synthesis failed: %s", error)
            self._send_json(500, {"error": f"Synthesis failed: {error}"})


def parse_args() -> argparse.Namespace:
    runtime = Path(os.environ.get("KITSUNE_TTS_RUNTIME_DIR", Path.home() / ".local/share/airi-local/kitsune-tts"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default=os.environ.get("KITSUNE_TTS_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("KITSUNE_TTS_PORT", "8765")))
    parser.add_argument("--repo", type=Path, default=Path(os.environ.get("KITSUNE_TTS_REPO", runtime / "repo")))
    parser.add_argument("--checkpoint", type=Path, default=Path(os.environ.get("KITSUNE_TTS_CHECKPOINT", runtime / "weights/nyra-250k.pth")))
    parser.add_argument("--config", type=Path, default=Path(os.environ.get("KITSUNE_TTS_CONFIG", runtime / "weights/config.json")))
    parser.add_argument("--device", default=os.environ.get("KITSUNE_TTS_DEVICE", "cpu"))
    parser.add_argument("--no-fast-cpu", action="store_true", default=os.environ.get("KITSUNE_TTS_FAST_CPU", "1") == "0")
    parser.add_argument("--model-id", default=os.environ.get("KITSUNE_TTS_MODEL_ID", ""))
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if not (args.repo / "kitsune" / "api.py").is_file():
        print(f"Kitsune/Nyra repository not found at {args.repo}", file=sys.stderr)
        return 1
    if not args.checkpoint.is_file() or not args.config.is_file():
        print(f"Model files not found: {args.checkpoint} / {args.config}", file=sys.stderr)
        return 1

    import espeakng_loader

    os.environ.setdefault("PHONEMIZER_ESPEAK_LIBRARY", espeakng_loader.get_library_path())
    os.environ.setdefault("PHONEMIZER_ESPEAK_DATA_PATH", espeakng_loader.get_data_path())
    sys.path.insert(0, str(args.repo))

    from kitsune import KitsuneSynthesizer

    model_id = args.model_id or args.checkpoint.stem
    print(
        f"Loading Kitsune-TTS model {args.checkpoint.name} on {args.device} "
        f"(fast_cpu={not args.no_fast_cpu})...",
        flush=True,
    )
    synthesizer = KitsuneSynthesizer(
        checkpoint=str(args.checkpoint),
        config=str(args.config),
        device=args.device,
        fast_cpu=not args.no_fast_cpu,
    )
    server = KitsuneServer((args.host, args.port), synthesizer, model_id=model_id)
    print(
        f"Kitsune-TTS listening on http://{args.host}:{args.port}/ "
        f"(voices: {', '.join(voice['id'] for voice in server.voices)})",
        flush=True,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
