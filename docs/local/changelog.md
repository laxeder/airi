# Changelog local (branch `local`)

Registro das alterações feitas neste fork em relação ao `upstream/main`. A cada mudança relevante, adicione uma entrada no topo com data, objetivo, arquivos principais e forma de reverter.

## 2026-12-28 — WhatsApp: tipo de conversa (pessoal/grupo) e últimas 20 mensagens como contexto

### Objetivo

- Fazer a IA distinguir conversa individual (pessoal 1:1) de conversa em grupo e receber as últimas 20 mensagens da conversa como contexto, tanto no filtro do módulo WhatsApp quanto no modelo normal que responde no chat.

### Principais alterações

- `services/whatsapp-bridge/main.go`: mantém um histórico por conversa com as últimas 20 mensagens (recebidas e enviadas pelo dono, estas últimas via `handleOwnMessage`), persistido em `history.json`; cada payload de webhook ganha `recentMessages` (mais antigas primeiro). Comunicação continua sem expor IDs na UI.
- `packages/stage-ui/src/libs/whatsapp/types.ts` e `payload.ts`: novo tipo `WhatsAppHistoryMessage` e normalização de `recentMessages` (até 20 itens), com `senderName`, `fromMe`, `type`, `text`, `timestamp` e `messageId` opcional.
- `packages/stage-ui/src/stores/modules/whatsapp.ts`: formata o histórico para os prompts (`- Remetente: texto`) e o injeta em `whatsapp.message`; envia também `whatsapp.background` como `systemPromptSupplement` ao modelo normal do chat.
- `packages/stage-shared/src/prompts/catalog.ts`: `whatsapp.system` e `whatsapp.message` explicam `individual` (pessoal 1:1) versus `grupo` (várias pessoas, nem toda mensagem é para o dono) e incluem `{{history}}`; novo prompt `whatsapp.background` leva tipo de conversa e histórico ao modelo normal do chat; `whatsapp.report` mantém o aviso visível.
- `services/whatsapp-bridge/README.md`: documenta `history.json`, mensagens próprias e `recentMessages`.
- Testes: Go `TestRecentMessagesKeepsLastTwentyAndPersists`; TS `payload.test.ts` com normalização de `recentMessages`.

### Validação

- `go test ./...` (services/whatsapp-bridge), typecheck de `stage-shared`/`stage-ui`, testes de payload (5/5) e prompts (5/5) OK; binário Go recompilado.
- Simulação no app real com grupo `Teste Contexto`, histórico de Ana/Bruno/Alex e mensagem atual mencionando Alex: filtro ativou, relatório de fundo entrou no chat e a Megu (modelo normal do chat) respondeu ao dono resumindo que a Ana perguntou se o deploy sai hoje. Mensagens/eventos de teste removidos.

### Reversão

- `git revert <commit>`; recompilar o binário Go e reiniciar o app. O histórico antigo em `history.json` pode ser removido manualmente se necessário.

## 2026-12-28 — WhatsApp em duas etapas: filtro do módulo + resposta pelo modelo normal do chat

### Objetivo

- Usar o modelo do módulo WhatsApp apenas para decidir se a mensagem recebida deve ativar a IA (e produzir um relatório de fundo). Quando ativar, o relatório entra no chat como aviso e a resposta é gerada pelo modelo normal do personagem no chat, mantendo personalidade, histórico, memória, ferramentas e voz.

### Principais alterações

- `packages/stage-ui/src/stores/modules/whatsapp.ts`: `processMessage` agora chama o modelo do WhatsApp em uma etapa separada (`whatsapp.system` + `whatsapp.message`) para avaliar a mensagem; se retornar vazio/`IGNORAR`, o evento fica `ignored` sem tocar no chat; se ativar, monta o relatório com `whatsapp.report` e chama `chat.notifyConversation` sem `systemPromptSupplement` nem `modelOverride`, então o modelo normal do chat responde ao dono.
- `packages/stage-ui/src/composables/text-generation.ts`: opção `reasoning?: 'disabled' | 'enabled' | 'default'` em `generateText`; o WhatsApp usa `reasoning: 'default'` para respeitar o modo de raciocínio configurado no provedor (modelos locais de raciocínio, como `nemotron-3.5-bolt`, precisam do raciocínio ativo para seguir o filtro).
- `packages/stage-shared/src/prompts/catalog.ts`: `whatsapp.system` vira o prompt do filtro de ativação; `whatsapp.message` ajustado como entrada do filtro; novo `whatsapp.report` (template do relatório de fundo adicionado ao chat, com variáveis de origem e `{{report}}`).
- `packages/i18n/src/locales/{pt-BR,en}/settings.yaml`: descrições de prompt e modelo do WhatsApp atualizadas para explicar o filtro e a resposta pelo modelo normal do personagem.

### Validação

- Typecheck de `stage-shared`/`stage-ui`, testes de prompts (5/5) e de `text-generation` (3/3) OK.
- Simulação no app real com grupo `Teste Filtro`: mensagem sem menção ao dono → `ignored` sem aviso no chat; mensagem mencionando `alex` → relatório de fundo adicionado como aviso e resposta gerada pelo modelo normal da personagem (Megu), dirigida ao dono. Mensagens/eventos de teste removidos.

### Reversão

- `git revert <commit>`; o módulo volta a usar o modelo do WhatsApp para gerar a resposta diretamente no chat.

## 2026-12-28 — WhatsApp: deixar explícito que a mensagem é externa e a resposta é para o dono

### Objetivo

- Evitar que o modelo interprete a mensagem recebida pelo WhatsApp como se o dono estivesse falando diretamente com ele (por exemplo, respondendo "Oi, Laxeder" em vez de avisar o dono sobre a mensagem do Laxeder no grupo).

### Principais alterações

- `packages/stage-shared/src/prompts/catalog.ts`: `whatsapp.system` passa a distinguir explicitamente que a mensagem é de outra pessoa no WhatsApp do dono e que a resposta é para o dono no chat da AIRI; `whatsapp.message` ganha cabeçalho `[MENSAGEM EXTERNA RECEBIDA NO WHATSAPP — NÃO É O DONO FALANDO COM VOCÊ]` e rodapé com lembrete de origem e de que a resposta é para o dono, não para o remetente.

### Validação

- Testes de prompts (5/5) e typecheck de `stage-shared` OK; simulação com chat/grupo `Teste Framing 2` e remetente `Laxeder`: a resposta passou a ser dirigida ao dono ("Sim, eu vi a mensagem que o Laxeder enviou no grupo ... O que você gostaria...") em vez de saudar o remetente; mensagens de teste removidas depois.

### Reversão

- `git revert <commit>`; prompts voltam ao formato anterior.

## 2026-12-28 — WhatsApp entra no chat da IA como aviso e o personagem decide se responde

### Objetivo

- Fazer mensagens recebidas pelo WhatsApp serem processadas pela conversa ativa da IA (personagem, histórico, memória, ferramentas e voz), e não por uma chamada isolada de modelo; a IA deve entender que é uma mensagem do WhatsApp, seguir o prompt configurado e decidir se comenta/age no chat ou fica em silêncio.
- Corrigir o histórico do módulo, que marcava mensagens como "Respondido" mesmo sem resposta real.

### Principais alterações

- `packages/stage-ui/src/stores/modules/whatsapp.ts`: o processamento agora envia a mensagem como aviso (`chat.notifyConversation` com `source: 'WhatsApp'`, texto de `whatsapp.message`, `whatsapp.system` como `systemPromptSupplement` e modelo do módulo/personagem como `modelOverride`) para a sessão ativa do chat; aguarda o turno e lê a resposta proativa real via `chat.replyOf`. Sem texto ou com `IGNORAR` → status `ignored`; com resposta → `answered`; falha do chat → `error`. Remove a chamada direta a `generateText`.
- `packages/stage-ui/src/stores/chat.ts`: `ChatSendPayload`/`notifyConversation` aceitam `systemPromptSupplement` e `modelOverride` opcionais por requisição; `prepareSend` e `resolveStep` usam o override sem trocar personagem, histórico ou ferramentas.
- `packages/stage-shared/src/prompts/catalog.ts`: `whatsapp.system` reescrito para orientar a personagem do chat a usar as instruções do dono, responder no chat quando fizer sentido e não escrever nada (em vez de responder "IGNORAR") quando não houver o que comentar.

### Validação

- Typechecks `stage-ui`, `stage-pages`, `stage-tamagotchi`, `stage-shared` OK; testes de prompts (5/5) e payload WhatsApp (4/4) passando.
- Em execução real no app: mensagens reais do WhatsApp apareceram no histórico como avisos (não como mensagem do dono), o personagem respondeu de forma proativa no chat usando o contexto/prompt (ex.: mensagem recebida do Laxeder sobre o que outra pessoa falou), mensagens sem interesse ficaram sem resposta com status `ignored`, e eventos sem texto passaram a ser `ignored` em vez de `answered`. O teste manual inserido no chat foi removido depois.

### Reversão

- `git revert <commit>`; o armazenamento de eventos e chats do módulo permanece compatível.

## 2026-12-28 — WhatsApp: mensagens de contatos com LID voltam a casar com os chats selecionados

### Objetivo

- Corrigir o caso em que mensagens reais chegavam à ponte e ao processo main do AIRI, mas não eram processadas nem apareciam no histórico: contatos recentes do WhatsApp chegam com JID `@lid`, enquanto a lista de chats usa o JID de telefone `@s.whatsapp.net`; a comparação por id falhava.

### Principais alterações

- `services/whatsapp-bridge/main.go`: `resolveMessageJIDs` escolhe o JID de telefone alternativo (`SenderAlt`/`RecipientAlt`) ou resolve o LID pelo mapa do whatsmeow (`Store.LIDs.GetPNForLID`) antes de montar `chatId`/`senderId`; `chatName` busca o nome do contato pelo JID canônico; `/chats` canoniza chats conhecidos com LID e mescla com o contato de telefone equivalente, preservando `lastSeenAt` e evitando duplicatas; contatos usam JID sem dispositivo.
- Testes em `services/whatsapp-bridge/main_test.go` para preferência PN sobre LID e resolução de mensagem direta com `SenderAlt`; binário Go recompilado fora do repositório.

### Validação

- `go test ./...` passando; após reiniciar o app, `/chats` mesclou o chat conhecido com LID em `Laxeder Pessoal` (`@s.whatsapp.net`) com o `lastSeenAt` da mensagem recebida, mantendo 1008 chats; o processamento via webhook interno com chat selecionado respondeu pelo modelo Ollama configurado e gravou evento no histórico.

### Reversão

- `git revert <commit>` e recompilar `services/whatsapp-bridge`; mensagens com LID voltam a não casar com a seleção por telefone.

## 2026-12-28 — WhatsApp como módulo nativo no lugar do módulo Integrações

### Objetivo

- Transformar a integração de WhatsApp em um módulo do sistema, dentro de **Configurações → Módulos**, removendo a aba/página específica de Integrações e toda a configuração manual de webhooks, roteiros prontos, IDs, nomes e identidade do dono.
- Ter prompt livre digitado pelo usuário, seleção visual de chats (com busca e filtro por tipo), modelo próprio do módulo com seletores iguais aos da Consciência e override por personagem.

### Principais alterações

- **Página do módulo**: `packages/stage-pages/src/pages/settings/modules/whatsapp.vue` (rota `/settings/modules/whatsapp`, sem `settingsEntry`) substitui `integrations.vue`/`integrations.search.ts`; item `whatsapp` em `use-modules-list.ts` (categoria Mensagens) e `settings-search.ts`.
- **Prompt livre**: removidos `recipes.ts`, `IntegrationRecipeId` e os campos de roteiro/prompt por chat; o módulo tem um único `FieldTextArea` de prompt. Os prompts configuráveis passaram a ser `whatsapp.system` e `whatsapp.message` (sem IDs de chat/remetente, sem dados brutos), editáveis em Configurações → Prompts.
- **Chats**: ponte Go expõe `GET /chats` (grupos via `GetJoinedGroups`, contatos nomeados via store de contatos, mais chats conhecidos persistidos em `chats.json`). A página lista apenas nomes, com busca e filtro Todos/Contatos/Grupos, checkboxes para selecionar/deselecionar e botão de atualizar; nenhum ID, nome ou número é digitado ou exibido.
- **Sem webhook visível**: removidos URL/token/regenerar, webhook de saída, notificação configurável, identidade do dono, `chatMode`, campos manuais de chat e roteiros. O webhook continua apenas como transporte interno entre a ponte Go e o processo main do AIRI.
- **Modelo do módulo**: novo store `packages/stage-ui/src/stores/modules/whatsapp.ts` com `activeProvider`/`activeModel`/`customModelName` próprios, seletores de provedor/modelo no padrão da Consciência (com busca e modelo personalizado) e fallback inicial para o modelo global da Consciência quando vazio.
- **Override por personagem**: `AiriExtension.modules.whatsapp` (`types/airiCard.ts`), editor de personagem (`CardEditor.vue`), `airi-card-editor.ts`, import/export e normalização do card; o processamento resolve o modelo pelo personagem ativo via `useCharacterRuntimeConfig().resolveStageCharacter()`.
- **Tipos/ponte**: `libs/whatsapp/{types.ts,payload.ts}` substituem `libs/integrations`; bridge do renderer/main/Eventa atualizados (sem `postWebhook`), store antigo removido.
- **Go/Whatsmeow**: `services/whatsapp-bridge/main.go` ganhou `/chats`, persistência de chats conhecidos, nomes amigáveis para contatos/grupos sem nome e fallback de remetente sem ID; binário recompilado fora do repositório.

### Validação

- Typechecks `stage-ui`, `stage-pages`, `stage-tamagotchi`, `stage-shared` OK; testes novos/atualizados: payload WhatsApp 4/4, card editor 5/5, prompts 5/5, auth 1/1, Go 4/4; ESLint sem erros nos arquivos alterados.
- Em CDP no app real: Configurações não mostra mais Integrações; Módulos mostra WhatsApp; página exibe conexão, prompt, seletores de modelo e 1008 chats reais (22 grupos, 986 contatos) com busca/filtro, sem IDs/roteiro/webhook/owner; editor de personagem mostra seção WhatsApp; processamento simulado com Ollama respondeu `OK` e histórico não contém `@g.us`.

### Reversão

- `git revert <commit>`; a sessão SQLite do WhatsApp permanece no diretório de dados local fora do repositório. Recompilar o binário Go ou reverter `services/whatsapp-bridge` junto.

## 2026-12-28 — Layout compacto e redimensionável para superfícies do painel

### Objetivo

- O painel web aparecia sempre com a largura mínima de Configurações (600 px) e ocupava toda a altura da tela, parecendo tela cheia. Superfícies agora podem declarar um layout próprio, com largura/altura iniciais, mínimas e máximas e redimensionamento vertical.

### Principais alterações

- `FullscreenSurfaceLayout` em `apps/stage-tamagotchi/src/renderer/components/fullscreen/surfaces.ts` (`minWidth`, `defaultWidthShare`, `maxWidth`, `minHeight`, `heightShare`, `maxHeight`, `marginBottom`, `resizableHeight`). A superfície `web` usa 320 px de largura mínima, 32% de largura inicial, máximo 760 px, altura inicial 72% (máx. 860 px), margem inferior de 24 px e redimensionamento vertical; Configurações/Chat continuam com o comportamento anterior.
- `use-fullscreen-layout.ts` passou a considerar o layout da superfície atual (incluindo `useFullscreenStore`), persistir largura do painel web em `fullscreen.web-surface-width` e altura em `fullscreen.web-surface-height`, e expor `surfaceHeight`, `surfaceLayout` e os handlers de arraste vertical da borda superior.
- `fullscreen-overlay.vue` aplica altura/margem inferior quando a superfície tem altura limitada (cantos arredondados e sombra) e mostra uma alça horizontal no topo para redimensionar a altura quando `resizableHeight` está ligado.

### Validação

- Typecheck de `stage-tamagotchi` e testes de `fullscreen.test.ts`; painel web em tamanho compacto (cerca de 1/3 da largura e 72% da altura), redimensionável nas bordas esquerda e superior, sem afetar Configurações/Chat.

### Reversão

- `git revert <commit>`; remover `layout` da superfície `web` volta ao tamanho de tela cheia compartilhado.

## 2026-12-28 — Painel Web genérico na ilha de tela cheia

### Objetivo

- Permitir abrir uma URL local configurada (por variável de ambiente) como um terceiro painel na ilha flutuante do modo tela cheia, ao lado de Configurações e Chat, com abertura automática quando o serviço local informa uma sessão ativa em `/healthz`.

### Principais alterações

- `FullscreenSurfaceId` ganhou `'web'` (`apps/stage-tamagotchi/src/shared/eventa/index.ts`); `fullscreenSurfaces.web` em `apps/stage-tamagotchi/src/renderer/components/fullscreen/surfaces.ts` (ícone de terminal, painel assíncrono e `prepare` que exige URL configurada); o botão só aparece na ilha quando `VITE_AIRI_WEB_PANEL_URL` está definida.
- Novos `web-panel-config.ts`, `web-panel.vue` (iframe em tela cheia do painel, com sandbox e permissões de clipboard) e `web-panel-watcher.vue` (consulta `healthz` do serviço a cada 1 s e abre o painel quando `activeSessionId` muda para um id ativo; não reabre se o usuário fechar enquanto a mesma sessão continua ativa). Configurável por `VITE_AIRI_WEB_PANEL_URL`, `VITE_AIRI_WEB_PANEL_LABEL` e `VITE_AIRI_WEB_PANEL_AUTO_OPEN=0` para desligar a abertura automática.
- `apps/stage-tamagotchi/src/renderer/App.vue` monta o watcher apenas em janelas que hospedam o modo tela cheia; i18n pt-BR/en recebeu `fullscreen-island.web`.
- A URL/label reais ficam fora do repositório, exportadas pelo launcher local.

### Validação

- Typecheck de `stage-tamagotchi`; o watcher e o painel são genéricos e não referenciam serviços ou protocolos específicos no código do repositório.

### Reversão

- `git revert <commit>`; remover as variáveis `VITE_AIRI_WEB_PANEL_*` do launcher também oculta o botão e desliga a abertura automática.

## 2026-12-28 — Timeout configurável por servidor MCP

### Objetivo

- Permitir que ferramentas MCP legítimas com tarefas longas (esperas de vários minutos) não sejam abortadas pelo timeout fixo de 10 s do host, sem aumentar o tempo de todas as chamadas.

### Principais alterações

- `ElectronMcpStdioServerConfig`/`ElectronMcpHttpServerConfig` (`apps/stage-tamagotchi/src/shared/eventa/index.ts`) e schemas em `apps/stage-tamagotchi/src/shared/mcp-config.ts` aceitam `timeoutMs` opcional (inteiro positivo, até 24 h).
- `apps/stage-tamagotchi/src/main/services/airi/mcp-servers/index.ts`: `callTool` usa `timeoutMs` do servidor (quando definido) como `timeout` e `timeout + 5 s` como `maxTotalTimeout`; sem `timeoutMs`, mantém os padrões anteriores (10 s / 15 s). Requisições bundled de captura Wayland continuam com seu timeout próprio.
- Configuração fica no `mcp.json` de cada máquina (fora do repositório), por servidor.

### Validação

- Typecheck de `stage-tamagotchi` e testes de `mcp-config`/`mcp-servers` (padrões antigos preservados).

### Reversão

- `git revert <commit>`; remover `timeoutMs` dos servidores em `mcp.json` volta ao timeout padrão.

## 2026-12-28 — Ferramentas globais/por personagem

### Objetivo

- Permitir habilitar/desabilitar qualquer ferramenta em escopo global ou por personagem.

### Principais alterações

- **Preferências de ferramentas**: `packages/stage-ui/src/stores/tool-preferences.ts` (`tools.disabled` global + overrides no card em `extensions.airi.tools.overrides`, ações sincronizadas via `pinia-plugin-synced`); tipos em `packages/stage-ui/src/types/airiCard.ts`; normalização/preservação em `packages/stage-ui/src/stores/modules/airi-card.ts`.
- **Catálogo e UI**: `packages/stage-ui/src/libs/tool-catalog.ts` com as ferramentas criadas sob demanda; página `packages/stage-pages/src/pages/settings/modules/tools.vue` (busca, ativar/desativar todas, escopo global e por personagem, reset de override); entrada em `use-modules-list.ts`; i18n pt-BR/en; `mcp-catalog` store replicada para listar as ferramentas MCP descobertas.
- **Filtragem**: `resolveLlmTools` ganhou `isToolEnabled`; `useLLM.stream` repassa o filtro; `chat.ts` aplica a política da persona do turno e também deixa de injetar prompts de memória/cartões/perguntas/receitas quando a ferramenta correspondente está desligada; o executor MCP (`mcp-runtime.ts`) bloqueia chamadas a ferramentas MCP individuais desabilitadas, inclusive pelo proxy `server::tool`.

### Validação

- Typecheck/lint: `stage-ui`, `stage-pages`, `stage-tamagotchi` OK; teste novo de filtro em `tool-resolver.test.ts` passando.
- App Electron (CDP): página Ferramentas listando os itens; toggle global e override por personagem sincronizando da janela de Configurações para o líder; chamada via proxy MCP bloqueada quando desabilitada.

### Reversão

- `git revert <commit>`. Remover a página/store de ferramentas desativa os interruptores.

## 2026-12-27 — Áudio contínuo: cortar silêncio do Kitsune, flush imediato e frases maiores

### Objetivo

- O áudio saía picotado e com pausas longas entre trechos. Três causas:
  1. o Kitsune-TTS devolvia ~0,8 s de silêncio no início e ~0,2 s no fim de cada clip;
  2. o corte antecipado estava agressivo demais (máximo 6 palavras), gerando vários clips curtos por frase;
  3. o `writeFlush` após cada segmento não era processado imediatamente pelo leitor de graphemes do chunker (lookahead de 1 grapheme), atrasando a síntese até chegar mais texto ou fechar o stream.

### Principais alterações

- **Kitsune TTS** (`scripts/local/kitsune-tts/server.py`): `_trim_silence` remove silêncio inicial/final antes de responder (threshold 0.005, padding 25 ms); válido para WAV e PCM.
- **Segmentação natural** (`packages/core-agent/src/voice/output/speech-transformation/segmenter.ts`): `earlyFlush` agora corta em pontuação fraca após 4 palavras e só usa o limite de palavras em 20 (antes 6), evitando picotar frases.
- **Flush imediato** (`packages/pipelines-audio/src/processors/tts-chunker.ts`): `createTtsSegmentStream` envia dois `TTS_FLUSH_INSTRUCTION` (e `special + flush`) para liberar o primeiro do lookahead do `readGraphemeClusters`, fazendo o trecho atual ir para TTS sem esperar o próximo token/fim do stream.
- Dists de `@proj-airi/pipelines-audio` e `@proj-airi/core-agent` reconstruídos.

### Validação

- Clip Kitsune: antes 4,27 s com 0,80 s de silêncio inicial; depois 3,53 s com 25 ms de padding em cada ponta, síntese em ~0,69 s.
- Teste de `VoiceController` com `earlySpeechFlush` passa a sintetizar o primeiro trecho imediatamente após o `write`, sem esperar `end()`; 32 testes de segmentador/response passando.
- Serviço `kitsune-tts` reiniciado; app reiniciado.

### Reversão

- `git revert <commit>`. Para desligar o trim, remova a chamada `_trim_silence` em `server.py`; para voltar ao limite anterior, altere `maximumWords` em `segmenter.ts`.

## 2026-12-27 — Correção do salvamento de memória (modelos que liam pattern \S como um caractere)

### Objetivo

- O modelo `xiaomi/mimo-v2.6-flash` (OpenRouter) interpretava `pattern: "\\S"` nos campos `description` e `body` da ferramenta `builtIn_writeMemory` como “um único caractere não espaço”, salvando entradas como `"A"`, `"B"`, `"O"`, `"S"` e entrando em loop de tentativas.

### Principais alterações

- **Schema da ferramenta** (`packages/stage-ui/src/tools/memory.ts`): removido `regex(/\S/)` de `description`/`body` (não vai mais `pattern` no JSON Schema); a validação de texto em branco passou para o `execute`, antes de qualquer escrita, com a mesma mensagem de erro por entrada.
- Textos de descrição dos campos reforçam que deve ser texto real, nunca um único caractere.
- Teste do schema atualizado para exigir ausência de `pattern`.

### Validação

- Reprodução com o modelo real: antes salvava `description/body = "O"`; depois da correção a chamada gerou `"O usuário gosta de café sem açúcar"` / `"O usuário gosta de café sem açúcar."` e salvou corretamente.
- Entradas de lixo criadas pelo bug (`A`, `B`, `d`, `f`, `e`, `a`, `S`, `O`) removidas do perfil; memória legítima sobre a programação da AIRI criada corretamente.

### Reversão

- `git revert <commit>`. Reintroduzir o `regex(/\S/)` no schema reativa o bug em modelos que interpretam `pattern` literalmente.

## 2026-12-27 — Fala imediata de cada frase (incluindo pré-ferramenta)

### Objetivo

- A fala do preâmbulo antes de uma ferramenta estava sendo cancelada e o primeiro trecho da resposta final só saía depois de a mensagem estar quase/ totalmente pronta, porque o corte esperava 10 palavras e o TTS levava ~0,6 s.
- O comportamento correto é falar tudo o que for escrito, em frases curtas, começando pelo preâmbulo e continuando na resposta final sem cortar nem esperar a mensagem inteira.

### Principais alterações

- **Sem cancelamento no tool call** (`packages/stage-ui/src/components/scenes/Stage.vue`, `stores/voice.ts`): removido o hook que chamava `voice.restartSpeech` para descartar o preâmbulo; a fala agora permanece no mesmo `SpeechStream` e o preâmbulo é reproduzido enquanto a ferramenta roda.
- **Primeiro trecho mais curto** (`packages/core-agent/src/voice/output/speech-transformation/segmenter.ts`): com `earlyFlush`, o limite padrão caiu de 10 para **6 palavras** (e pontuação fraca após 3 palavras), então a síntese começa quase junto com o início do texto.
- **Testes ajustados** para o novo limite de 6 palavras.

### Validação

- `core-agent` build/typecheck OK; testes de segmentador/response passando (32).
- `stage-ui` typecheck OK; app reiniciado.

### Reversão

- `git revert <commit>`. Para voltar ao corte em 10 palavras, altere `maximumWords` em `segmenter.ts`.

## 2026-12-27 — Fala frase a frase (início imediato do áudio)

### Objetivo

- A síntese só começava depois que uma frase inteira (ou uma mensagem longa sem pontuação) era fechada, e a resposta final após ferramenta podia levar todo o texto antes do primeiro áudio.
- O áudio deve começar na primeira frase/trecho e reproduzir continuamente, sem esperar a mensagem inteira ficar pronta.

### Principais alterações

- **Segmentação antecipada** (`packages/core-agent/src/voice/output/speech-transformation/segmenter.ts`): `MarkdownSegmenter` aceita `{ earlyFlush, minimumWords, maximumWords }`; com `earlyFlush`, divide em vírgula/dois-pontos/travessão após 3 palavras ou em espaço após 10 palavras, retornando o primeiro limite seguro em vez do último; texto que chega de uma vez é entregue em vários segmentos.
- **SpeechStream** (`packages/core-agent/src/voice/output/response.ts`): novos campos de `SpeechOutput` `earlySpeechFlush` e `synthesisConcurrency`; `write`/`special` drenam todos os segmentos prontos do segmentador; pipeline usa a concorrência configurada.
- **TTS local** (`packages/stage-ui/src/stores/modules/speech.ts`): Kitsune-TTS e Kokoro local usam `earlySpeechFlush: true` e `synthesisConcurrency: 1`, garantindo ordem FIFO no servidor local (que serializa inferência) e início do áudio no primeiro trecho.
- **Testes**: casos no segmentador e em `response.test.ts` validando o flush antecipado antes do fim da mensagem.

### Validação

- Teste de tempo real com Kitsune-TTS e uma mensagem única de 41 palavras sem pontuação: primeira síntese iniciou em 0,03 s, primeiro `PLAY` em **0,87 s**, com os trechos seguintes sintetizados/reproduzidos em sequência antes do fim total (4,26 s).
- `core-agent` build/typecheck OK; 32 testes de segmentador/response passando; `stage-ui` typecheck OK; eslint sem erros.

### Reversão

- `git revert <commit>`. Para desligar apenas o comportamento, remova `earlySpeechFlush`/`synthesisConcurrency` de `packages/stage-ui/src/stores/modules/speech.ts`; o segmentador continua com o comportamento antigo por padrão.

## 2026-12-27 — STT local em GPU (Whisper large-v3-turbo) e fala sem preâmbulo de ferramenta

### Objetivo

- Reduzir a latência do ciclo de voz: o STT anterior (Speaches CPU, `faster-whisper-small`) descia o modelo após 5 min ociosos, levava ~1,7 s por fala e o app esperava ~4,2 s de silêncio antes de transcrever; a reescrita e o julgamento de fim de fala adicionavam chamadas extras.
- Evitar que a AIRI fale o preâmbulo de uma rodada que vai chamar ferramenta (ex.: "vou consultar"), que fica obsoleto quando o resultado chega.
- Mover o STT local para Whisper **large-v3-turbo** com faster-whisper em CUDA, mantendo o endpoint OpenAI-compatible.

### Principais alterações

- **Servidor STT local** (`scripts/local/whisper-stt/server.py` + `start.sh`): FastAPI/uvicorn OpenAI-compatible (`/v1/audio/transcriptions`, `/v1/models`, `/health`) com `faster-whisper` em CUDA (`int8_float16`, fallback CPU), modelo `large-v3-turbo` carregado uma vez e mantido em memória; decode WAV/PCM em numpy e fallback PyAV para outros contêineres; CORS liberado; logs com tempo de transcrição. Serviço systemd de usuário `faster-whisper-stt.service`; runtime fora do repo em `~/.local/share/airi-local/whisper-stt`.
- **Endpointing** (`packages/stage-ui/src/stores/voice.ts`, `modules/hearing.ts`): `supportsInterimTranscription` identifica provedores com saída em streaming; o juiz de fim de fala só roda quando há transcrição interina (com STT em lote o texto pausado é vazio), e a espera de silêncio cai de `pauseMs + graceMs = 4,2 s` para ~`1,0 s` (grace 1,8 s apenas com streaming).
- **UI de Audição** (`packages/stage-pages/src/pages/settings/modules/hearing/index.vue`): checkbox de fim de fala desabilitado com aviso quando o provedor não é streaming.
- **Fala com ferramentas** (`packages/core-agent` hooks + `stage-ui`): novo hook `onToolCallStart` emitido em `tool-call-start` (e como fallback em `tool-call`); `VoiceStore.restartSpeech` cancela a fala enfileirada da rodada atual e abre um novo produtor para a resposta final; `Stage.vue` registra o hook. Assim o preâmbulo antes da ferramenta não é falado (ou é interrompido antes de tocar) e apenas o resultado final é sintetizado.
- **i18n**: textos de fim de fala ajustados (pt-BR/en) para o novo tempo e aviso de streaming.
- **Perfil local**: STT ativo atualizado para `large-v3-turbo`; `rephraseEnabled` e `endJudgeEnabled` desligados para o provedor em lote.

### Validação

- Servidor novo: `/health` reporta `large-v3-turbo` em CUDA; fala de 5,45 s transcrita em **~0,57 s** (modelo quente ~0,32 s) contra ~1,7 s do Speaches CPU; teste direto retornou `"Olá, tudo bem, qual é a previsão do tempo para amanhã em São Paulo?"`.
- `core-agent` build/typecheck OK; testes novos de `onToolCallStart` passam (os 3 testes de prompt em inglês já falham por causa do fallback pt-BR). `stage-ui`/`stage-pages` typecheck OK; teste browser `restarts speech after a tool call and keeps the final answer speakable` passou; eslint sem erros.
- Serviço `faster-whisper-stt` habilitado/ativo em `127.0.0.1:8000`; container `whisper-stt` parado e com restart desabilitado.

### Reversão

- `git revert <commit>` e reativar o container antigo (`docker update --restart=unless-stopped whisper-stt && docker start whisper-stt`), parando `systemctl --user disable --now faster-whisper-stt.service`. O runtime/modelo fora do repo pode ser removido de `~/.local/share/airi-local/whisper-stt`.

## 2026-12-27 — Velocidade da fala visível na página Fala

### Objetivo

- O controle de velocidade do Kitsune-TTS existia apenas na página de provedor e ficava pouco descoberto; além disso, abrir a página de um provedor ainda não configurado falhava com `DataCloneError` no `ensureProvider`.

### Principais alterações

- **Configurações → Fala** (`packages/stage-pages/src/pages/settings/modules/speech.vue`): adicionado slider **Velocidade** (0.5x–2.0x, padrão 1.0x) na seção *Configuração de Voz* quando o provedor ativo usa `voiceSettings.speed` (inclui Kitsune-TTS e VOICEVOX); alterações são salvas em `providers.configured.<id>.config.voiceSettings.speed` com debounce e revalidação do provedor.
- **Correção do provedor** (`packages/stage-ui/src/stores/providers/config.ts`): `ensureProvider` agora retorna o registro sem proxy reativo (via `getRawProvider`), evitando `DataCloneError` ao abrir a página de um provedor ainda não criado em memória.
- **i18n**: descrição `speed-description` adicionada em pt-BR/en.

### Validação

- Playwright/Brave em `localhost:5174`: página do Kitsune TTS abre sem erro e exibe Velocidade/Expressividade; slider da página **Fala** aparece para Kitsune e persiste `voiceSettings.speed` (testado 1.5x).
- 25 testes de `config.test.ts` passando; typecheck `stage-ui`/`stage-pages` OK; eslint sem erros.

### Reversão

- `git revert <commit>`. O slider pode ser removido da página `speech.vue`; a correção de `ensureProvider` é independente e deve ser mantida.

## 2026-12-27 — Catálogo ampliado: Live2D, filtros e fonte remota

### Objetivo

- Aumentar o catálogo de modelos e incluir Live2D, mantendo o repositório sem binários de modelos.
- Adicionar filtro por tags e por formato (VRM/Live2D), além da busca e categorias existentes.

### Principais alterações

- **Live2D** em `packages/stage-ui/src/libs/display-model-catalog.ts`: modelos oficiais do `Live2D/CubismWebSamples` (Haru, Hiyori, Mao, Mark, Natori, Ren, Rice e Wanko) e Senko (`Eikanya/Live2d-model`), montados em ZIP no momento da instalação a partir de listas de arquivos públicas; o ZIP é validado com `validateLive2DZip` antes de ser importado como `live2d-zip`.
- **Catálogo VRM ampliado** com `Pink Claw-Clip Girl` (CC0), `Mio/Rin/Kai` do projeto Anima, `Anime Girl/Anime Man` do Soul of Waifu e `UMP45`.
- **Fonte remota automática**: o store busca `https://raw.githubusercontent.com/uviapp/uvi-avatars/main/index.json` ao abrir o catálogo e mescla os 15 avatares VRoid com previews, autores e URLs; em caso de falha mantém o catálogo local e oferece **Tentar novamente**.
- **Filtros**: chips de categoria, chips de formato (Todos/VRM/Live2D), chips de tags com seleção múltipla (AND), tags clicáveis nos cards, contador de resultados e **Limpar filtros**; busca inclui tags.
- **Downloader**: `downloadCatalogModel` aceita VRM direto, ZIP Live2D direto ou fonte de arquivos (baixa cada arquivo, monta ZIP com JSZip e reporta progresso).
- **UI**: badge de formato e tamanho nos cards, ícone específico de Live2D, estado de carregamento/erro da fonte remota; i18n pt-BR/en atualizado.
- **Testes**: casos para metadados VRM/Live2D, montagem de ZIP Live2D, validação de assinatura, mapeamento do manifesto remoto e fallback de erro.

### Validação

- 12 testes de catálogo/store passando; typecheck de `stage-ui`/`stage-pages` OK; eslint sem erros.
- Playwright/Brave em `/settings/model-library`: 50 modelos carregados (35 estáticos + 15 remotos), filtro Live2D = 9, Live2D + tag `oficial` = 8, instalação real de `Mark (Live2D)` (12 arquivos, ZIP validado, preview gerado) e de `Epsilon` remoto (12.161.204 bytes, preview gerado).

### Reversão

- `git revert <commit>`. O catálogo remoto pode ser desligado removendo a chamada `loadRemoteCatalog` no componente do catálogo; os modelos Live2D podem ser removidos entrando no array `displayModelCatalog`.

## 2026-12-27 — Catálogo online de modelos VRM

### Objetivo

- Facilitar a importação de avatares: mostrar uma lista de modelos VRM públicos e instalar com um clique, sem empacotar binários de modelos no repositório.
- O usuário só baixa o arquivo ao clicar em **Instalar**; os metadados e URLs ficam no código, e os bytes são salvos no armazenamento local do app (IndexedDB).

### Principais alterações

- **Catálogo** em `packages/stage-ui/src/libs/display-model-catalog.ts`: 19 entradas VRM com nome, descrição, autor/fonte, categoria, tags, tamanho, preview opcional, URL de download e nome do arquivo. Fontes públicas usadas: `founden-bot/free-vrm-avatars`, `tegnike/deepseek-chan-vrm`, `madjin/vrm-samples` e `MJMoonbow/VRMavatars` (raw.githubusercontent.com, com CORS).
- **Downloader/validação** `downloadCatalogModel`: baixa em streaming com progresso, aceita cancelamento, rejeita HTTP de erro/arquivo vazio e valida a assinatura `glTF` antes de importar.
- **Store** `packages/stage-ui/src/stores/display-model-catalog.ts`: estados `installingIds`, `progress`, `errors`, `installedIds`; impede instalação duplicada; salva `catalogId` e `sourceUrl` no modelo importado.
- **UI** `packages/stage-ui/src/components/scenarios/settings/model-library/model-catalog.vue`: busca, filtros por categoria, cards com preview/tamanho/tags/autoria, botão **Instalar**, progresso percentual, cancelar, estado **Instalado** e erro com nova tentativa.
- **Biblioteca de modelos** (`model-library.vue`) e **seletor de modelos** (`model-selector.vue`) ganharam abas **Instalados** / **Catálogo online**; ao instalar pelo seletor o modelo fica marcado na lista de instalados.
- **Display models**: `DisplayModelFile` aceita `catalogId`/`sourceUrl` opcionais; `addDisplayModel` recebe metadados opcionais e tolera falha na geração de preview sem abortar a instalação.
- **i18n** pt-BR/en das abas, catálogo, categorias e mensagens.

### Validação

- Testes novos em `packages/stage-ui/src/libs/display-model-catalog.test.ts` e `packages/stage-ui/src/stores/display-model-catalog.test.ts` (catálogo sem binários, URLs HTTPS, download com progresso, erro HTTP, arquivo inválido, duplicidade e retry).
- Testes de `display-models` + catálogo: 44 passando; typecheck de `stage-ui` e `stage-pages` OK; eslint sem erros.
- Playwright/Brave em `/settings/model-library`: 19 cards, 10 previews remotas carregando, filtro “skinnie” retorna 3, instalação real de `skinnie4.vrm` (789.936 bytes) baixou de `raw.githubusercontent.com`, exibiu progresso, gerou preview local e marcou como **Instalado**; remoção também validada.

### Reversão

- `git revert <commit>`.
- Para desligar só o catálogo mantendo o código: remover a aba `ModelCatalog` de `model-library.vue`/`model-selector.vue`; nenhum modelo é baixado sem ação do usuário.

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

## 2026-12-28 — Módulo Integrações (webhooks/APIs, WhatsApp e prompts por chat)

### Objetivo

- Adicionar **Configurações → Módulos → Integrações** para cadastrar vários recursos externos baseados em API/webhook.
- Cada integração recebe mensagens por um endpoint local, processa o conteúdo com roteiros prontos, prompt geral, prompt específico por chat e modelo global ou sobrescrito pela integração, e devolve ao dono o que precisa ser dito/feito.
- Incluir um preset de **WhatsApp** com seleção de todos os chats ou somente chats escolhidos, prompt por chat e suporte a texto, áudio, imagem e documento.

### Principais alterações

- **Servidor local de webhooks** (`apps/stage-tamagotchi/src/main/services/airi/integrations/`): `POST /api/integrations/:id/webhook?token=...` em `127.0.0.1:8788` (configurável por `AIRI_INTEGRATIONS_HOST`/`AIRI_INTEGRATIONS_PORT`), com validação de token, limite de corpo, `GET /health`, repasse do evento ao renderer líder via Eventa e encerramento no ciclo de vida do app. Também expõe IPC para notificações do sistema, envio opcional de webhook de saída e download de mídia sem CORS.
- **Contrato Eventa** em `apps/stage-tamagotchi/src/shared/eventa/integrations.ts` e bridge em `apps/stage-tamagotchi/src/renderer/bridges/integrations.ts`, inicializada em `App.vue` e registrada em `main/index.ts`.
- **Runtime compartilhado** (`packages/stage-ui/src/stores/integrations.ts` e `packages/stage-ui/src/libs/integrations/`):
  - normalização de payloads genéricos e formatos comuns de bridge de WhatsApp (Evolution API, campos aninhados `data`/`payload`, arrays `messages`, mídia em URL/base64, menções);
  - filtro por todos os chats ou chats selecionados, com descoberta automática de chats e prompt por chat;
  - roteiros prontos: avisar menções/pedidos, sugerir resposta, resumir, extrair tarefas e personalizado;
  - transcrição de áudio com o provedor configurado em Ouvir/Fala (STT local), descrição opcional de imagem pelo modelo de visão configurado e extração de texto de documentos textuais;
  - modelo global do chat ou sobrescrita por integração (provedor + modelo);
  - resposta enviada por notificação do sistema, histórico na página, opcionalmente por webhook de saída com token Bearer; saída `IGNORAR` não notifica;
  - detecção simples de menções ao dono por nome/IDs e limite de histórico/deduplicação.
- **Página** `packages/stage-pages/src/pages/settings/modules/integrations.vue` com cadastro das integrações, URL do webhook, roteiro, prompts, modelo, chats/prompts por chat, identidade do dono, webhook de saída e histórico de mensagens processadas. Item adicionado em `use-modules-list.ts`, busca de configurações e i18n pt-BR/en.
- **Prompts configuráveis**: `integrations.system` e `integrations.event` adicionados ao catálogo em `packages/stage-shared/src/prompts/catalog.ts` e grupo **Integrações** na página de prompts.

### Validação

- Typecheck de `@proj-airi/stage-ui`, `@proj-airi/stage-pages`, `@proj-airi/stage-tamagotchi` e `@proj-airi/stage-shared`; testes de payload/recipes (6) e de autenticação do webhook (1) passando; eslint sem erros.
- No app Electron: webhook real aceito (202), token inválido recusado (401), integração removida retorna 404; resposta gerada pelo modelo global com menção ao dono; filtro “somente chats selecionados” ignorou chat novo e o cadastrou automaticamente; prompt específico do chat foi obedecido; áudio WAV base64 foi transcrito pelo STT local e processado; webhook de saída recebeu o JSON com `Authorization: Bearer`; página renderizou integrações, URLs, formulários e histórico.

### Reversão

- `git revert <commit>` remove o módulo, o servidor de webhooks, a página, as entradas de i18n e o item do menu. Como a configuração fica no perfil local (`integrations.items`/`integrations.events`), remova essas chaves se necessário; o servidor deixa de subir junto com o app.

## 2026-12-28 — Ponte WhatsApp em Go com Whatsmeow subindo junto com o AIRI

### Objetivo

- Fazer a integração de WhatsApp conectar de fato ao WhatsApp, em vez de depender apenas de um conector externo.
- Usar Go + Whatsmeow para parear por QR code e encaminhar mensagens recebidas para os webhooks das integrações WhatsApp do AIRI.
- Subir e encerrar a ponte junto com o app, com QR e status visíveis na página **Integrações**.

### Principais alterações

- **Serviço Go** em `services/whatsapp-bridge/`:
  - `main.go` usa `go.mau.fi/whatsmeow` com sessão SQLite (`whatsmeow/store/sqlstore` + `go-sqlite3`) em `WHATSAPP_BRIDGE_DATA_DIR` (padrão local fora do repo);
  - pareamento por QR code (PNG data URL, renovado automaticamente), status de conexão/JID/nome, logout e configuração de webhooks via HTTP local em `127.0.0.1:8790` (`GET /health`, `GET /status`, `POST /config`, `POST /logout`);
  - encaminha texto, áudio, imagem, documento e vídeo como JSON canônico aceito pelo normalizador do AIRI, incluindo `mediaBase64`/`mediaMimeType`/`fileName` para mídias até 12 MB e menções (`mentionedJid`);
  - ignora mensagens próprias (`fromMe`), status/broadcast e newsletters; guarda nomes de grupos em cache; README com build/execução e contrato do payload.
- **Supervisor no processo main** `apps/stage-tamagotchi/src/main/services/airi/integrations/whatsapp-bridge.ts`:
  - inicia o binário `~/.local/share/airi-local/whatsapp-bridge/whatsapp-bridge` (configurável por `AIRI_WHATSAPP_BRIDGE_BIN`/`AIRI_WHATSAPP_BRIDGE_RUNTIME_DIR`) junto com o início do AIRI e encerra no stop do app; reutiliza uma instância já ativa e tenta reiniciar se cair;
  - envia automaticamente para `POST /config` as URLs dos webhooks de todas as integrações `kind: 'whatsapp'` ativas, atualizando quando tokens/estado mudam;
  - registra IPC `integrationsGetWhatsAppBridgeInfo` para a UI saber URL/disponibilidade da ponte.
- **Contrato/estado**: `IntegrationWebhookRegistration.kind` e `IntegrationsWhatsAppBridgeInfo` em `packages/stage-ui/src/libs/integrations/types.ts`; store expõe `whatsappBridge`; bridge do renderer atualiza a informação em qualquer janela (inclusive Configurações) e só processa webhooks na janela líder.
- **Acesso direto**: a página Integrações também tem `settingsEntry: true` e aparece na lista inicial de Configurações, como a página Ferramentas, além de ficar dentro de Configurações → Módulos.
- **QR resiliente**: quando o canal de pareamento expira ou cai antes de ler o QR, a ponte desconecta o cliente antigo e reinicia o fluxo de QR automaticamente após alguns segundos.
- **Página Integrações**: seção **Conexão WhatsApp (Go + Whatsmeow)** em cada integração WhatsApp, com status (aguardando pareamento/conectado), QR code, nome/JID, contagem de webhooks ativos e botão **Desconectar** com confirmação.
- **Sincronização no início**: a bridge do renderer reenvia os webhooks quando a janela principal vira líder, garantindo que os destinos da ponte Go sejam configurados mesmo quando o evento de liderança chega depois do carregamento inicial.

### Validação

- `go test ./...` em `services/whatsapp-bridge` passando (3 testes); binário compilado em `~/.local/share/airi-local/whatsapp-bridge/whatsapp-bridge`.
- No app Electron: a ponte sobe automaticamente com o AIRI em `127.0.0.1:8790`, gera QR code, recebe `/config` com 1 webhook ao criar uma integração WhatsApp e a página em Configurações exibe o QR (320×320) e status; endpoint `/health` e `/status` respondem; integração existente configurada para o webhook do AIRI.
- Typecheck de `stage-ui`/`stage-pages`/`stage-tamagotchi`/`stage-shared` e eslint dos arquivos alterados (sem erros).

### Reversão

- `git revert <commit>` remove o serviço Go, o supervisor, a seção de QR e a sincronização de webhooks da ponte. O binário e os dados de sessão ficam fora do repo em `~/.local/share/airi-local/whatsapp-bridge` e podem ser removidos manualmente; o app deixa de iniciar a ponte.
