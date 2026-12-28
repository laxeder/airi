# Fork local — regras de desenvolvimento

Este repositório é um fork local do AIRI (`origin` aponta para o fork; `upstream` aponta para o repositório original).

## Regras obrigatórias

1. **Nunca** faça push, PR ou qualquer alteração no repositório original (`moeru-ai/airi`). Todo trabalho acontece neste fork.
2. **Nunca** commite desenvolvimento direto na branch `main`. A `main` existe apenas para espelhar o `upstream/main` e ser sincronizada.
3. Todo desenvolvimento, correção e customização deve ser commitado na branch `local`.
4. Mantenha a `main` sincronizada com o upstream e depois faça merge da `main` na `local` para trazer atualizações, resolvendo conflitos na `local`.
5. Antes de finalizar uma alteração, registre o que mudou em `docs/local/changelog.md` (o que, por quê, arquivos principais e como reverter).
6. Nunca commite dados privados (caminhos da máquina, usuário, tokens, chaves, logs). Notas específicas da máquina ficam fora do repositório em `$HOME/.local/state/airi-local/CONTEXT.md`.

## Fluxo de sincronização com o original

```sh
git fetch upstream
git checkout main
git merge --ff-only upstream/main
git push origin main
git checkout local
git merge main
```

Se o merge na `local` gerar conflito, resolva na `local` e commite normalmente. Nunca reescreva a `main` local.

## Customizações mantidas nesta branch

### Idioma e tradução

- Interface, mensagens e prompts padrão em **português do Brasil (pt-BR)**.
- Locale padrão e fallback: `pt-BR` (não mais inglês).
- Arquivos de locale em `packages/i18n/src/locales/pt-BR/`.
- Mapeamento de locales em `packages/i18n/src/index.ts` e registro em `packages/i18n/src/locales/index.ts`.
- Script auxiliar de tradução: `scripts/local/translate-i18n.mjs` (usa Ollama local; não é executado em runtime).

### Prompts configuráveis

- Catálogo de prompts padrão em pt-BR: `packages/stage-shared/src/prompts/catalog.ts`.
- Leitura, overrides e renderização de variáveis `{{nome}}`: `packages/stage-shared/src/prompts/index.ts`.
- Store reativo: `packages/stage-ui/src/stores/prompts.ts`.
- Página de edição: **Configurações → Prompts** (`/settings/prompts`), com busca, edição por prompt, restaurar padrão e restaurar todos.
- Overrides ficam na configuração de perfil `prompts.overrides` (sincronizada em `preferences`).
- Os prompts padrão são em pt-BR e cobrem chat, cartões de personagem, ferramentas/receitas, agentes internos, visão e contextos dinâmicos.

### Serviços locais usados pelo AIRI

- **TTS local**: Kitsune-TTS/Nyra-TTS nativo do AIRI em `http://127.0.0.1:8765/` (serviço `kitsune-tts`, provider **Kitsune TTS (Local)**, modelos `nyra-250k` (voz `nyra`) e `kitsune-v1` (vozes `emilia`, `frieren`, `zerotwo`, `violet`, `hiro`), pt-BR). Implementação/servidor em `scripts/local/kitsune-tts/`.
- **TTS local alternativo**: Kokoro-FastAPI em `http://127.0.0.1:8880/v1/` (container `kokoro-tts`), vozes pt-BR `pf_dora`, `pm_alex`, `pm_santa`, via provider **OpenAI Compatible**.
- **STT local**: faster-whisper com **Whisper large-v3-turbo** em CUDA em `http://127.0.0.1:8000/v1/` (serviço `faster-whisper-stt`, implementação em `scripts/local/whisper-stt/`), modelo `large-v3-turbo`, pt-BR; runtime (venv, bibliotecas CUDA e pesos) em `~/.local/share/airi-local/whisper-stt`. O container Speaches antigo (`whisper-stt`) ficou parado como fallback.
- **Catálogo online de modelos**: em Configurações → Biblioteca de modelos → **Catálogo online** (também no seletor de modelo), ~50 opções entre VRM e Live2D, com busca, filtros de categoria/formato/tags e fonte remota automática (`uviapp/uvi-avatars`); os arquivos só são baixados ao clicar em **Instalar** e nenhum binário fica no repositório. Metadados/URLs em `packages/stage-ui/src/libs/display-model-catalog.ts`.
- **Ferramentas por escopo**: página **Configurações → Módulos → Ferramentas** (`/settings/modules/tools`) lista todas as ferramentas (envio sob demanda, registradas, receitas e ferramentas MCP descobertas) com interruptores globais e por personagem. O global fica em `tools.disabled` (configuração de perfil); o personagem guarda overrides em `extensions.airi.tools.overrides` do card. As ações da store `useToolPreferencesStore` são sincronizadas (`pinia-plugin-synced`) para que a janela de Configurações escreva no líder; a filtragem acontece em `resolveLlmTools` (e no executor MCP para ferramentas atrás do proxy).

- **LLM local**: Ollama `gemma4:e2b` com `num_ctx 131072` em `http://127.0.0.1:11434/`.
- No AIRI, use o provider **Kitsune TTS (Local)** para o TTS nativo; o provider **OpenAI Compatible** continua disponível para TTS (Kokoro) e STT (`faster-whisper`, modelo `large-v3-turbo`). As Base URLs devem terminar com `/`.
- O servidor local de STT libera CORS para as origens do app (`http://localhost:5173`, `http://127.0.0.1:5173` etc.).
- Para menor latência com STT em lote (não-streaming), deixe **Fim da fala** desligado (ou use um provedor com transcrição em streaming) e **Reescrita da transcrição** desligada; o AIRI encerra a fala após ~1s de silêncio.

### Correções locais herdadas

- Remoção do Vue DevTools do build web e Electron.
- Correções no provider nativo `kokoro-local` (fallback de modelos, persistência de configuração e `resolveKokoroModelId`).
- Lista completa de alterações e histórico em `docs/local/changelog.md`.
