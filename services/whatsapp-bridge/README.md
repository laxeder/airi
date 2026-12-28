# AIRI WhatsApp Bridge

Local WhatsApp bridge for the **WhatsApp** setting module. It uses [whatsmeow](https://github.com/tulir/whatsmeow) to pair a WhatsApp companion device, list the account chats, and forward incoming messages to the AIRI WhatsApp module.

## What it does

- Pairs a WhatsApp account through a QR code shown in **Configurações → Módulos → WhatsApp**.
- Persists the session in a local SQLite database (`whatsapp.db`) and the recent conversation context in `history.json` under the data directory.
- Receives text, audio, image, document, and video messages (including the owner's own outgoing messages for context), downloads supported media, and forwards a normalized JSON payload with the last 20 messages of the chat to every enabled AIRI WhatsApp integration webhook.
- Lists joined groups and named contacts so the module page can offer searchable chat selection by name and type without typing IDs.
- Exposes a small loopback HTTP API for status, QR code, chats, internal webhook configuration, and logout.

## Build and run

The desktop app starts the compiled binary automatically when it exists at `$HOME/.local/share/airi-local/whatsapp-bridge/whatsapp-bridge` (override with `AIRI_WHATSAPP_BRIDGE_BIN`).

```sh
cd services/whatsapp-bridge
go build -o "$HOME/.local/share/airi-local/whatsapp-bridge/whatsapp-bridge" .
"$HOME/.local/share/airi-local/whatsapp-bridge/whatsapp-bridge"
```

Environment variables:

- `WHATSAPP_BRIDGE_ADDR`: loopback address (default `127.0.0.1:8790`).
- `WHATSAPP_BRIDGE_DATA_DIR`: SQLite database and local configuration directory (default `$HOME/.local/share/airi-local/whatsapp-bridge/data`).
- `WHATSAPP_BRIDGE_WEBHOOKS`: optional comma-separated fallback webhook URLs used when `config.json` is absent.

## HTTP API

- `GET /health`: liveness and connection summary.
- `GET /status`: connection state, paired JID, push name, and QR PNG data URL when pairing is needed.
- `GET /chats`: joined groups and named contacts, plus chats remembered from received messages (id is used internally by the UI as a key and is never displayed).
- `POST /config`: internal webhook target list used by the AIRI main process (`{ "webhooks": ["http://127.0.0.1:8788/api/integrations/whatsapp/webhook?token=<token>"] }`); not exposed in the UI.
- `POST /logout`: unlinks the current session and starts a new pairing flow.

## Payload sent to AIRI

The bridge posts one JSON body per message with the same fields the AIRI integration normalizer accepts: `chatId`, `chatName`, `isGroup`, `senderId`, `senderName`, `messageId`, `type`, `text`, `mediaBase64`, `mediaMimeType`, `fileName`, `mentions`, `fromMe`, `timestamp`, and `recentMessages` (the last 20 messages of that chat, oldest first, including incoming messages and the owner's own outgoing messages). Audio, image, and document media are downloaded up to 12 MB; larger or failed downloads carry `mediaError`.
