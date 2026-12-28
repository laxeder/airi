#!/usr/bin/env python3
"""Local HTTP server for Kitsune-TTS / Nyra-TTS.

The server exposes a small OpenAI-compatible speech API used by the AIRI
``kitsune-tts`` provider:

- ``GET /health``
- ``GET /v1/models``
- ``GET /voices`` and ``GET /v1/voices``
- ``POST /v1/audio/speech`` (``response_format``: ``wav`` or ``pcm``)

It can load more than one checkpoint at once. By default it loads the Nyra-TTS
voice (``nyra-250k``) and the multi-speaker Kitsune-TTS V1 checkpoint
(``kitsune-v1`` with Emilia, Frieren, Zero Two, Violet and Hiro).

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
from dataclasses import dataclass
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


def _trim_silence(audio: np.ndarray, sample_rate: int, threshold: float = 0.005, padding_ms: int = 25) -> np.ndarray:
    """Removes leading/trailing silence so consecutive speech clips play without long gaps."""
    if audio.size == 0:
        return audio
    above = np.flatnonzero(np.abs(audio) > threshold)
    if above.size == 0:
        return audio
    padding = max(0, int(sample_rate * padding_ms / 1000))
    start = max(0, int(above[0]) - padding)
    end = min(audio.size, int(above[-1]) + 1 + padding)
    return np.ascontiguousarray(audio[start:end])


VOICE_LABELS = {
    "nyra": {
        "name": "Nyra",
        "gender": "female",
        "description": "Voz Nyra — Kitsune-TTS (pt-BR)",
    },
    "emilia": {
        "name": "Emilia",
        "gender": "female",
        "description": "Emilia — voz suave, doce e gentil",
    },
    "frieren": {
        "name": "Frieren",
        "gender": "female",
        "description": "Frieren — voz calma, serena e estável",
    },
    "zerotwo": {
        "name": "Zero Two",
        "gender": "female",
        "description": "Zero Two — voz energética, provocadora e brincalhona",
    },
    "violet": {
        "name": "Violet",
        "gender": "female",
        "description": "Violet — voz formal, disciplinada e expressiva",
    },
    "hiro": {
        "name": "Hiro",
        "gender": "male",
        "description": "Hiro — voz jovem e calma (masculina)",
    },
}


def _voice_info(voice_id: str, model_id: str) -> dict[str, Any]:
    label = VOICE_LABELS.get(voice_id, {"name": voice_id.capitalize(), "gender": "female", "description": voice_id})
    return {
        "id": voice_id,
        "name": label["name"],
        "description": label["description"],
        "gender": label["gender"],
        "language": "pt-BR",
        "languages": [{"code": "pt-BR", "title": "Português (Brasil)"}],
        "model": model_id,
    }


@dataclass
class LoadedModel:
    model_id: str
    checkpoint: Path
    synthesizer: Any
    voices: list[dict[str, Any]]

    @property
    def sample_rate(self) -> int:
        return int(self.synthesizer.sample_rate)

    @property
    def device(self) -> str:
        return str(getattr(self.synthesizer, "device", "cpu"))

    @property
    def fast_cpu(self) -> bool:
        return bool(getattr(self.synthesizer, "fast_cpu", False))

    def as_payload(self) -> dict[str, Any]:
        return {
            "id": self.model_id,
            "model": self.model_id,
            "checkpoint": self.checkpoint.name,
            "sample_rate": self.sample_rate,
            "speakers": [voice["id"] for voice in self.voices],
            "voices": self.voices,
            "device": self.device,
            "fast_cpu": self.fast_cpu,
        }


class KitsuneServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address: tuple[str, int], models: list[LoadedModel]):
        if not models:
            raise ValueError("At least one Kitsune-TTS model must be loaded")
        super().__init__(address, KitsuneRequestHandler)
        self.models = {model.model_id: model for model in models}
        self.model_order = [model.model_id for model in models]
        self.voices = [voice for model in models for voice in model.voices]
        self.voice_models = {voice["id"]: voice["model"] for voice in self.voices}
        self.inference_lock = threading.Lock()
        self.started_at = int(time.time())

    def resolve_model_and_voice(self, requested_model: str, requested_voice: str) -> tuple[LoadedModel, str]:
        model_id = requested_model.strip().lower()
        voice = requested_voice.strip().lower()

        if model_id in self.models:
            model = self.models[model_id]
            available = [item["id"] for item in model.voices]
            if not voice:
                voice = available[0]
            if voice not in available:
                raise ValueError(
                    f"Voice '{voice}' is not available in model '{model_id}'. "
                    f"Available: {', '.join(available)}"
                )
            return model, voice

        # OpenAI-compatible clients can send a generic model name such as
        # "tts-1"; the voice uniquely identifies the loaded model in that case.
        if voice:
            owner = self.voice_models.get(voice)
            if owner:
                return self.models[owner], voice
            raise ValueError(
                f"Unknown voice '{voice}'. Available: {', '.join(self.voice_models)}"
            )

        if model_id:
            available = ", ".join(self.model_order)
            raise ValueError(f"Unknown model '{requested_model}'. Available: {available}")

        first = self.models[self.model_order[0]]
        return first, first.voices[0]["id"]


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
        models = [self.server.models[model_id] for model_id in self.server.model_order]
        first = models[0]

        if path in ("/", "/health", "/v1/health"):
            self._send_json(200, {
                "status": "ok",
                "engine": "kitsune-tts",
                "model": first.model_id,
                "models": [model.as_payload() for model in models],
                "sample_rate": first.sample_rate,
                "speakers": [voice["id"] for voice in self.server.voices],
                "voices": self.server.voices,
                "backend": "torch",
                "device": first.device,
                "fast_cpu": first.fast_cpu,
            })
            return

        if path in ("/v1/models", "/models"):
            self._send_json(200, {
                "object": "list",
                "data": [{
                    "id": model.model_id,
                    "object": "model",
                    "created": self.server.started_at,
                    "owned_by": "local",
                    "name": "Nyra TTS (Kitsune-TTS)" if model.model_id == "nyra-250k" else "Kitsune TTS V1",
                    "voices": [voice["id"] for voice in model.voices],
                } for model in models],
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

            requested_model = str(body.get("model", ""))
            requested_voice = str(body.get("voice", body.get("speaker", "")))
            model, voice = self.server.resolve_model_and_voice(requested_model, requested_voice)
            synthesizer = model.synthesizer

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

            audio = _trim_silence(audio, model.sample_rate)

            if response_format == "pcm":
                pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
                self._send_bytes(200, pcm.tobytes(), "audio/pcm")
            else:
                self._send_bytes(200, _wav_bytes(audio, model.sample_rate), "audio/wav")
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
    parser.add_argument("--model-id", default=os.environ.get("KITSUNE_TTS_MODEL_ID", "nyra-250k"))
    parser.add_argument(
        "--kitsune-checkpoint",
        type=Path,
        default=Path(os.environ.get("KITSUNE_TTS_KITSUNE_CHECKPOINT", runtime / "weights/kitsune/latest_model_fp16.pth")),
    )
    parser.add_argument(
        "--kitsune-config",
        type=Path,
        default=Path(os.environ.get("KITSUNE_TTS_KITSUNE_CONFIG", runtime / "weights/kitsune/model_config.json")),
    )
    parser.add_argument("--kitsune-model-id", default=os.environ.get("KITSUNE_TTS_KITSUNE_MODEL_ID", "kitsune-v1"))
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if not (args.repo / "kitsune" / "api.py").is_file():
        print(f"Kitsune/Nyra repository not found at {args.repo}", file=sys.stderr)
        return 1
    if not args.checkpoint.is_file() or not args.config.is_file():
        print(f"Model files not found: {args.checkpoint} / {args.config}", file=sys.stderr)
        return 1

    specs: list[tuple[str, Path, Path]] = [(args.model_id, args.checkpoint, args.config)]
    if args.kitsune_checkpoint.is_file() and args.kitsune_config.is_file():
        specs.append((args.kitsune_model_id, args.kitsune_checkpoint, args.kitsune_config))
    else:
        print(
            f"Kitsune-TTS V1 files not found at {args.kitsune_checkpoint} / {args.kitsune_config}; "
            "serving only the Nyra voice.",
            file=sys.stderr,
        )

    import espeakng_loader

    os.environ.setdefault("PHONEMIZER_ESPEAK_LIBRARY", espeakng_loader.get_library_path())
    os.environ.setdefault("PHONEMIZER_ESPEAK_DATA_PATH", espeakng_loader.get_data_path())
    sys.path.insert(0, str(args.repo))

    from kitsune import KitsuneSynthesizer

    loaded: list[LoadedModel] = []
    for model_id, checkpoint, config in specs:
        print(
            f"Loading Kitsune-TTS model {checkpoint.name} as '{model_id}' on {args.device} "
            f"(fast_cpu={not args.no_fast_cpu})...",
            flush=True,
        )
        synthesizer = KitsuneSynthesizer(
            checkpoint=str(checkpoint),
            config=str(config),
            device=args.device,
            fast_cpu=not args.no_fast_cpu,
        )
        speakers = synthesizer.list_speakers() or [model_id]
        loaded.append(LoadedModel(
            model_id=model_id,
            checkpoint=checkpoint,
            synthesizer=synthesizer,
            voices=[_voice_info(speaker, model_id) for speaker in speakers],
        ))

    server = KitsuneServer((args.host, args.port), loaded)
    summaries = ", ".join(
        f"{model_id}={', '.join(voice['id'] for voice in model.voices)}"
        for model_id, model in server.models.items()
    )
    print(
        f"Kitsune-TTS listening on http://{args.host}:{args.port}/ ({summaries})",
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
