# Changelog local (branch `local`)

Registro das alterações feitas neste fork em relação ao `upstream/main`. A cada mudança relevante, adicione uma entrada no topo com data, objetivo, arquivos principais e forma de reverter.

## 2026-12-27 — Suporte local ao Kitsune-TTS com voz Nyra

### Objetivo

- Adicionar suporte nativo ao motor Kitsune-TTS (Nyra-TTS, pt-BR) no módulo de fala do AIRI.
- Rodar o motor localmente e configurar a voz Nyra como TTS global.

### Principais alterações

- **Servidor local** em `scripts/local/kitsune-tts/`: `server.py` expõe `/health`, `/voices`, `/v1/models` e `/v1/audio/speech` (WAV/PCM) usando o pacote de inferência Nyra-TTS/Kitsune-TTS; `start.sh` e `README.md` documentam o runtime externo (pesos e venv em `$HOME/.local/share/airi-local/kitsune-tts`).
- **Provider portátil** `kitsune-tts` em `packages/provider-inference/src/providers/local/kitsune-tts/`: configuração `baseUrl` (`http://127.0.0.1:8765/`), controles `speed` e `noiseScale`, modelo `nyra-250k`, catálogo de vozes vindo do servidor, validação de URL e conectividade.
- **Registro**: provider adicionado ao registro portátil, atributos de catálogo (`freeLocal`), testes de runtime matrix/definições e testes unitários do provider.
- **Página de configurações** `packages/stage-pages/src/pages/settings/providers/speech/kitsune-tts.vue`, com sliders de velocidade/expressividade, validação e playground de voz.
- **i18n**: chaves do provider em `packages/i18n/src/locales/{pt-BR,en}/settings.yaml`.
- **Configuração global**: perfil local com provider `kitsune-tts` configurado em `http://127.0.0.1:8765/`, modelo `nyra-250k` e voz `nyra`; serviço de usuário systemd `kitsune-tts.service` habilitado.

### Vozes do Kitsune V1

- O servidor local agora carrega também o checkpoint oficial **Kitsune-TTS V1** (`latest_model_fp16.pth` + `model_config.json` em `weights/kitsune/`) e expõe o modelo `kitsune-v1` com as vozes `emilia`, `frieren`, `zerotwo` (Zero Two), `violet` e `hiro`.
- `GET /v1/models` lista `nyra-250k` e `kitsune-v1`; `GET /voices` retorna todas as vozes com o campo `model`; `POST /v1/audio/speech` resolve o checkpoint pelo `model` ou pela voz (aceita modelos genéricos como `tts-1` para clientes OpenAI Compatible) e rejeita voz incompatível com o modelo informado.
- O provider `kitsune-tts` lista os dois modelos e marca cada voz com `compatibleModels`; no AIRI, selecione **Kitsune TTS V1 (5 vozes)** em Configurações → Fala para ver e escolher Emilia, Frieren, Zero Two, Violet ou Hiro.
- A página do provider resolve o modelo pela voz escolhida no playground, então qualquer voz funciona no preview mesmo sem trocar o modelo global.

### Reversão

- Reverter o commit desta alteração com `git revert <commit>`.
- Desabilitar/remover o serviço local: `systemctl --user disable --now kitsune-tts.service` e remover `~/.config/systemd/user/kitsune-tts.service`; os dados do runtime ficam em `$HOME/.local/share/airi-local/kitsune-tts`.

## 2026-12-27 — Migração para o fork local, pt-BR e prompts configuráveis

### Objetivo

- Parar de usar o checkout antigo e rodar o AIRI a partir deste fork.
- Traduzir a interface e os prompts padrão para pt-BR, com fallback em pt-BR.
- Tornar configurável todo prompt injetado no modelo que antes era constante no código.
- Manter o ambiente local já configurado (Ollama, Kokoro TTS, Speaches STT).

### Principais alterações

- **Documentação local**: `docs/local/README.md`, `docs/local/changelog.md` e seção de regras no `AGENTS.md`.
- **i18n pt-BR**:
  - Novo locale `packages/i18n/src/locales/pt-BR/`.
  - Registro em `packages/i18n/src/locales/index.ts`, `packages/i18n/src/index.ts` e `packages/i18n/package.json`.
  - Fallback padrão alterado de `en` para `pt-BR` em `packages/i18n/src/fallback.ts`, `startup-fallback.ts`, módulos de i18n dos apps e configuração do processo main do Electron.
  - Script de tradução em `scripts/local/translate-i18n.mjs`.
- **Catálogo de prompts**:
  - `packages/stage-shared/src/prompts/catalog.ts` e `index.ts` com definições em pt-BR e placeholders `{{variavel}}`.
  - Store `packages/stage-ui/src/stores/prompts.ts` persistindo overrides em `prompts.overrides`.
  - Página `packages/stage-pages/src/pages/settings/prompts/index.vue` (Configurações → Prompts), com 91 prompts catalogados, busca, edição, restaurar padrão e restaurar todos.
  - Overrides persistidos em `prompts.overrides`; integração nos pontos de injeção do chat (mensagens de sistema, memória, cartas, perguntas, receitas, busca web, MCP, agentes de voz, visão, autoaprovação, Spark Notify e contextos dinâmicos).
  - Integração nos pontos de injeção: chat/runtime, cartões de personagem, ferramentas (memória, busca web, MCP, perguntas, cartas, receitas), agentes (voz, revisão de fatos, cartas de ferramenta, autoaprovação, Spark Notify), visão e contextos dinâmicos.
- **Ambiente local**: o checkout antigo e os atalhos antigos foram removidos/substituídos; novos atalhos em `~/.local/bin/airi-{desktop,web}.sh` e Desktop Entry apontam para este fork. Perfil Electron preservado com Ollama, Kokoro TTS e Speaches STT configurados; prompts padrão dos cards existentes migrados para pt-BR.
- **Testes executados**: typecheck de `@proj-airi/stage-shared`, `@proj-airi/core-agent`, `@proj-airi/agents`, `@proj-airi/stage-ui`, `@proj-airi/stage-pages`, `@proj-airi/stage-web` e `@proj-airi/stage-tamagotchi`; testes de i18n, receita de prompt, runtime prompt, interrupções, Live2D ACT e contexto.

### Reversão

- Para reverter uma alteração específica, use `git log` na branch `local` e `git revert <commit>`.
- Para comparar com o original: `git diff upstream/main..local`.


## Prompts vazios desativam a injeção

- Um override salvo como string vazia (`""`) agora significa **prompt desativado**: o backend retorna texto vazio e os pontos de injeção ignoram essa seção em vez de cair no padrão em pt-BR.
- A distinção é feita entre chave ausente (usa o padrão) e chave presente vazia/só espaços (desativa). A página **Configurações → Prompts** permite salvar o campo vazio, mostra o selo **Desativado — não será injetado** e persiste `""` em `prompts.overrides`; **Restaurar padrão** remove o override.
- Foram ajustados para ignorar prompts vazios: system prompt do chat e espaço de receita, compactação, contexto de voz/interrupções, cartas, contextos dinâmicos (conta, Minecraft, runtime, referências de tarefa), bloco de contexto/segmentos renderizados, toolset (cabeçalho e prompts), busca na web, visão, diretor de arte, Spark Notify, autoaprovação e instruções dos agentes (voz, fatos de perfil e cartas de ferramenta).
- Testes adicionados em `packages/stage-shared/src/prompts/index.test.ts` e `packages/stage-ui/src/stores/prompts.test.ts`; salvamento vazio validado na UI (`stored: {"chat.format-rules": ""}`, recarga e restauração).


## Correção: prompt legado de widgets em pt-BR

- Cards já migrados guardavam o texto traduzido `## Instrução: Criação de widgets (legado/manual)` em `modules.artistry.widgetInstruction`. A detecção de padrão legado só reconhecia os prefixos em inglês, então o texto continuava sendo injetado no system prompt mesmo com o prompt do catálogo desativado.
- `isLegacyDefaultArtistryWidget` agora reconhece também os prefixos em pt-BR (`legado/manual` e `geração de imagem`) e ignora espaços iniciais; o texto legado é normalizado para o override atual (vazio = não injetar).


## Painel experimental de tarefas oculto por padrão

- O painel "Conjuntos de trabalho da tarefa · Experimental" aparecia sempre no compositor do chat quando o recurso estava disponível, mesmo desligado.
- Adicionada a feature flag local `task-working-sets` (desligada por padrão, desktop) em Configurações → Sistema → Experimental. O painel só aparece com a flag ligada ou se já houver uma tarefa ativa no chat; assim, um chat sem o experimento fica limpo.
