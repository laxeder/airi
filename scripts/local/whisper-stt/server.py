"""Local OpenAI-compatible Speech-to-Text server backed by faster-whisper on CUDA.

Runtime files (venv, model weights) live outside the repository under
~/.local/share/airi-local/whisper-stt. The server keeps the model loaded so
requests do not pay a cold-start cost after idle periods.
"""

from __future__ import annotations

import io
import logging
import os
import threading
import time
import wave
from typing import Any

import numpy as np
import uvicorn
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from faster_whisper import WhisperModel

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
LOGGER = logging.getLogger("whisper-stt")

RUNTIME_ROOT = os.environ.get(
    "WHISPER_STT_RUNTIME_DIR",
    os.path.expanduser("~/.local/share/airi-local/whisper-stt"),
)
MODEL_PATH = os.environ.get(
    "WHISPER_STT_MODEL_PATH",
    os.path.join(RUNTIME_ROOT, "models", "large-v3-turbo"),
)
MODEL_ID = os.environ.get("WHISPER_STT_MODEL_ID", "large-v3-turbo")
HOST = os.environ.get("WHISPER_STT_HOST", "127.0.0.1")
PORT = int(os.environ.get("WHISPER_STT_PORT", "8000"))
DEFAULT_LANGUAGE = os.environ.get("WHISPER_STT_LANGUAGE", "pt")
REQUESTED_DEVICE = os.environ.get("WHISPER_STT_DEVICE", "cuda")
REQUESTED_COMPUTE_TYPE = os.environ.get("WHISPER_STT_COMPUTE_TYPE", "int8_float16")
SAMPLE_RATE = 16000

if not os.path.isdir(MODEL_PATH):
    raise SystemExit(f"Whisper model directory not found: {MODEL_PATH}")

def load_model() -> tuple[WhisperModel, str, str]:
    attempts = [(REQUESTED_DEVICE, REQUESTED_COMPUTE_TYPE)]
    if REQUESTED_DEVICE != "cpu":
        attempts.append(("cpu", "int8"))
    last_error: Exception | None = None
    for device, compute_type in attempts:
        started = time.perf_counter()
        try:
            model = WhisperModel(
                MODEL_PATH,
                device=device,
                compute_type=compute_type,
                local_files_only=True,
            )
            LOGGER.info(
                "Loaded Whisper model %s from %s on %s (%s) in %.2fs",
                MODEL_ID,
                MODEL_PATH,
                device,
                compute_type,
                time.perf_counter() - started,
            )
            return model, device, compute_type
        except Exception as error:  # noqa: BLE001 - fallback to CPU is intentional
            last_error = error
            LOGGER.warning("Could not load Whisper on %s (%s): %s", device, compute_type, error)
    raise RuntimeError(f"Unable to load Whisper model: {last_error}")


MODEL, DEVICE, COMPUTE_TYPE = load_model()
MODEL_LOCK = threading.Lock()
CREATED_AT = int(time.time())
APP = FastAPI(title="AIRI Local Whisper STT", version="1.0.0")

APP.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def decode_wav(data: bytes) -> np.ndarray:
    with wave.open(io.BytesIO(data), "rb") as wav:
        channels = wav.getnchannels()
        sample_width = wav.getsampwidth()
        sample_rate = wav.getframerate()
        frames = wav.readframes(wav.getnframes())

    if sample_width == 1:
        samples = (np.frombuffer(frames, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    elif sample_width == 2:
        samples = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    elif sample_width == 4:
        samples = np.frombuffer(frames, dtype=np.int32).astype(np.float32) / 2147483648.0
    else:
        raise ValueError(f"Unsupported WAV sample width: {sample_width}")

    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)

    if sample_rate != SAMPLE_RATE and len(samples) > 1:
        duration = len(samples) / sample_rate
        target_length = max(1, int(round(duration * SAMPLE_RATE)))
        source_positions = np.linspace(0.0, duration, num=len(samples), endpoint=False)
        target_positions = np.linspace(0.0, duration, num=target_length, endpoint=False)
        samples = np.interp(target_positions, source_positions, samples).astype(np.float32)

    return np.ascontiguousarray(samples, dtype=np.float32)


def decode_audio(data: bytes, filename: str) -> np.ndarray:
    if not data:
        raise ValueError("Empty audio upload")
    if data[:4] == b"RIFF" or filename.lower().endswith(".wav"):
        return decode_wav(data)

    # Other containers (webm/ogg/mp3) are decoded through PyAV when needed.
    import av

    chunks: list[np.ndarray] = []
    with av.open(io.BytesIO(data), mode="r") as container:
        stream = container.streams.audio[0]
        resampler = av.AudioResampler(format="flt", layout="mono", rate=SAMPLE_RATE)
        for frame in container.decode(stream):
            for resampled in resampler.resample(frame):
                chunks.append(resampled.to_ndarray().reshape(-1).astype(np.float32))
    if not chunks:
        raise ValueError("No audio frames decoded")
    return np.ascontiguousarray(np.concatenate(chunks), dtype=np.float32)


def normalize_language(language: str | None) -> str | None:
    value = (language or DEFAULT_LANGUAGE).strip()
    if not value or value.lower() in {"auto", "detect"}:
        return None
    return value.split("-")[0].split("_")[0].lower()


def serialize_segment(segment: Any) -> dict[str, Any]:
    return {
        "id": segment.id,
        "seek": segment.seek,
        "start": float(segment.start),
        "end": float(segment.end),
        "text": segment.text,
        "tokens": list(segment.tokens or []),
        "temperature": float(segment.temperature),
        "avg_logprob": float(segment.avg_logprob),
        "compression_ratio": float(segment.compression_ratio),
        "no_speech_prob": float(segment.no_speech_prob),
    }


@APP.get("/")
def root() -> dict[str, Any]:
    return {"status": "ok", "engine": "faster-whisper", "model": MODEL_ID, "device": DEVICE}


@APP.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "engine": "faster-whisper",
        "model": MODEL_ID,
        "model_path": MODEL_PATH,
        "device": DEVICE,
        "compute_type": COMPUTE_TYPE,
        "language": DEFAULT_LANGUAGE,
    }


@APP.get("/v1/models")
def list_models() -> dict[str, Any]:
    return {
        "object": "list",
        "data": [
            {
                "id": MODEL_ID,
                "object": "model",
                "created": CREATED_AT,
                "owned_by": "local",
            },
        ],
    }


@APP.post("/v1/audio/transcriptions")
async def transcribe(
    file: UploadFile = File(...),
    model: str = Form(default=MODEL_ID),
    language: str | None = Form(default=None),
    prompt: str | None = Form(default=None),
    response_format: str = Form(default="json"),
    temperature: float | None = Form(default=None),
) -> Any:
    started = time.perf_counter()
    try:
        audio = decode_audio(await file.read(), file.filename or "recording.wav")
    except Exception as error:  # noqa: BLE001 - invalid uploads are client errors
        raise HTTPException(status_code=400, detail=f"Invalid audio: {error}") from error

    audio_duration = len(audio) / SAMPLE_RATE
    normalized_language = normalize_language(language)
    options: dict[str, Any] = {
        "language": normalized_language,
        "beam_size": 5,
        "vad_filter": True,
        "vad_parameters": {"min_silence_duration_ms": 250},
        "condition_on_previous_text": False,
    }
    if prompt and prompt.strip():
        options["initial_prompt"] = prompt.strip()
    if temperature is not None:
        options["temperature"] = temperature

    try:
        with MODEL_LOCK:
            segments, info = MODEL.transcribe(audio, **options)
            items = [serialize_segment(segment) for segment in segments]
    except Exception as error:  # noqa: BLE001 - provider failure
        LOGGER.exception("Transcription failed")
        raise HTTPException(status_code=500, detail=str(error)) from error

    text = "".join(item["text"] for item in items).strip()
    elapsed = time.perf_counter() - started
    LOGGER.info(
        "Transcribed %.2fs audio with %s in %.3fs (requested model=%s, lang=%s, device=%s) -> %r",
        audio_duration,
        MODEL_ID,
        elapsed,
        model,
        info.language,
        DEVICE,
        text[:120],
    )

    if response_format == "text":
        return PlainTextResponse(text)
    if response_format == "verbose_json":
        return {
            "task": "transcribe",
            "language": info.language,
            "duration": float(info.duration),
            "text": text,
            "segments": items,
        }
    return {"text": text}


if __name__ == "__main__":
    uvicorn.run(APP, host=HOST, port=PORT, log_level="info")
