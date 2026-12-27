# Kitsune-TTS / Nyra-TTS local server

Servidor HTTP local usado pelo provider `kitsune-tts` do AIRI. O runtime
(repositório Nyra-TTS, pesos e virtualenv) fica fora do checkout do AIRI:

```
${KITSUNE_TTS_RUNTIME_DIR:-$HOME/.local/share/airi-local/kitsune-tts}/
  repo/                 # clone de NakamuraIA/Nyra-TTS (motor Kitsune-TTS)
  weights/nyra-250k.pth # gerador publicado em Nakamuraa/Nyra-TTS
  weights/config.json
  venv/                 # Python com torch CPU, phonemizer, num2words, espeakng-loader
```

## Instalação (usuário, sem sudo)

```sh
RUNTIME="$HOME/.local/share/airi-local/kitsune-tts"
mkdir -p "$RUNTIME/weights"
git clone --depth 1 https://github.com/NakamuraIA/Nyra-TTS.git "$RUNTIME/repo"
curl -fL -o "$RUNTIME/weights/nyra-250k.pth" https://huggingface.co/Nakamuraa/Nyra-TTS/resolve/main/nyra-250k.pth
curl -fL -o "$RUNTIME/weights/config.json" https://huggingface.co/Nakamuraa/Nyra-TTS/resolve/main/config.json
python3 -m venv "$RUNTIME/venv"
"$RUNTIME/venv/bin/python" -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.16.0+cpu
"$RUNTIME/venv/bin/python" -m pip install numpy phonemizer num2words espeakng-loader
```

O `espeak-ng` vem do pacote `espeakng-loader` (biblioteca + dados em pt-BR),
então não é necessário instalar nada no sistema.

## Executar

```sh
scripts/local/kitsune-tts/start.sh
```

A porta padrão é `127.0.0.1:8765`. Variáveis: `KITSUNE_TTS_PORT`,
`KITSUNE_TTS_DEVICE` (`cpu` ou `cuda`), `KITSUNE_TTS_FAST_CPU` (`1`/`0`).
No AIRI, o provider **Kitsune TTS (Local)** usa `http://127.0.0.1:8765/`,
modelo `nyra-250k` e voz `nyra`.

Endpoints: `GET /health`, `GET /voices`, `GET /v1/models`,
`POST /v1/audio/speech` (compatível com OpenAI para `input`, `voice`,
`response_format`, `speed`; aceita também `noise_scale` e `length_scale`).
