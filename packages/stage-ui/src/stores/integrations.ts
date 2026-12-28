import type { TranscriptionProvider } from '@proj-airi/provider-inference'

import type { NormalizedIncomingMessage } from '../libs/integrations/payload'
import type {
  IntegrationChatRule,
  IntegrationEvent,
  IntegrationItem,
  IntegrationKind,
  IntegrationsBridge,
  IntegrationsServerInfo,
  IntegrationsWhatsAppBridgeInfo,
  IntegrationWebhookEnvelope,
} from '../libs/integrations/types'

import { errorMessageFrom } from '@moeru/std'
import { defineProfileSetting, useProfileSetting } from '@proj-airi/stage-shared/storage'
import { generateTranscription } from '@xsai/audio'
import { nanoid } from 'nanoid'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { useTextGeneration } from '../composables/text-generation'
import { useVisionInference } from '../composables/vision/use-vision-inference'
import {
  findChatRule,
  isChatAllowed,
  isIgnoreOutput,
  isOwnerMentioned,
  normalizeWebhookPayload,
  truncateText,
} from '../libs/integrations/payload'
import { DEFAULT_INTEGRATION_GENERAL_PROMPT, getIntegrationRecipe } from '../libs/integrations/recipes'
import { useConsciousnessStore } from './modules/consciousness'
import { useHearingStore } from './modules/hearing'
import { useVisionStore } from './modules/vision/store'
import { usePromptOverridesStore } from './prompts'
import { useProviderConfigStore } from './providers/config'
import { useProviderStore } from './providers/provider'

defineProfileSetting('integrations', 'items', { syncGroup: 'preferences', secret: true })
defineProfileSetting('integrations', 'events', { syncGroup: 'none' })

const DEFAULT_HOST = '127.0.0.1'
const DEFAULT_PORT = 8788
const MAX_EVENTS = 100
const MAX_DEDUPE = 500
const PROCESS_TIMEOUT_MS = 120_000

let bridge: IntegrationsBridge | undefined

export function setIntegrationsBridge(next: IntegrationsBridge | undefined) {
  bridge = next
}

export function getIntegrationsBridge() {
  return bridge
}

function nowIso() {
  return new Date().toISOString()
}

function createToken() {
  return nanoid(40)
}

function defaultChats(): IntegrationChatRule[] {
  return []
}

function createIntegrationItem(kind: IntegrationKind): IntegrationItem {
  const kindLabel = kind === 'whatsapp' ? 'WhatsApp' : 'Webhook'
  const now = nowIso()
  return {
    id: `${kind}-${nanoid(8)}`,
    name: kindLabel,
    kind,
    enabled: true,
    token: createToken(),
    recipeId: kind === 'whatsapp' ? 'mention-watcher' : 'summarize',
    generalPrompt: DEFAULT_INTEGRATION_GENERAL_PROMPT,
    providerId: '',
    modelId: '',
    chatMode: kind === 'whatsapp' ? 'all' : 'all',
    chats: defaultChats(),
    ownerName: '',
    ownerIds: '',
    responseWebhookUrl: '',
    responseWebhookToken: '',
    createdAt: now,
    updatedAt: now,
  }
}

function decodeBase64(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^,]*,/, '')
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1)
    bytes[index] = binary.charCodeAt(index)
  return bytes
}

function parseDataUrl(value: string): { mime: string, base64: string } | undefined {
  const match = value.match(/^data:([^;,]+)?(?:;base64)?,(.*)$/s)
  if (!match)
    return undefined
  return {
    mime: match[1] || 'application/octet-stream',
    base64: match[2] || '',
  }
}

function messageKey(integrationId: string, message: NormalizedIncomingMessage) {
  return `${integrationId}:${message.messageId || `${message.chatId}:${message.senderId}:${message.text}:${message.timestamp ?? ''}`}`
}

export const useIntegrationsStore = defineStore('integrations', () => {
  const items = useProfileSetting<IntegrationItem[]>('integrations.items', [])
  const events = useProfileSetting<IntegrationEvent[]>('integrations.events', [])
  const serverInfo = ref<IntegrationsServerInfo>({
    host: DEFAULT_HOST,
    port: DEFAULT_PORT,
    baseUrl: `http://${DEFAULT_HOST}:${DEFAULT_PORT}`,
  })
  const whatsappBridge = ref<IntegrationsWhatsAppBridgeInfo>({ url: 'http://127.0.0.1:8790', available: false })
  const processing = ref(0)

  const consciousness = useConsciousnessStore()
  const providersStore = useProviderStore()
  const providerConfig = useProviderConfigStore()
  const hearing = useHearingStore()
  const vision = useVisionStore()
  const promptOverrides = usePromptOverridesStore()
  const { generateText } = useTextGeneration()
  const { runVisionInference } = useVisionInference()

  const chains = new Map<string, Promise<void>>()
  const seenKeys: string[] = []
  const seen = new Set<string>()

  const integrations = computed(() => items.value ?? [])
  const configured = computed(() => integrations.value.some(item => item.enabled))

  const webhookRegistrations = computed(() => integrations.value.map(item => ({
    id: item.id,
    token: item.token,
    enabled: item.enabled,
    kind: item.kind,
  })))

  function integrationById(id: string) {
    return integrations.value.find(item => item.id === id)
  }

  function webhookUrl(integration: IntegrationItem) {
    const base = serverInfo.value.baseUrl.replace(/\/+$/, '')
    return `${base}/api/integrations/${encodeURIComponent(integration.id)}/webhook?token=${encodeURIComponent(integration.token)}`
  }

  function createIntegration(kind: IntegrationKind) {
    const item = createIntegrationItem(kind)
    items.value = [...integrations.value, item]
    return item.id
  }

  function updateIntegration(id: string, patch: Partial<IntegrationItem>) {
    const current = integrationById(id)
    if (!current)
      return
    items.value = integrations.value.map(item => item.id === id
      ? { ...item, ...patch, id: item.id, updatedAt: nowIso() }
      : item)
  }

  function removeIntegration(id: string) {
    items.value = integrations.value.filter(item => item.id !== id)
  }

  function regenerateToken(id: string) {
    updateIntegration(id, { token: createToken() })
  }

  function rememberChat(integrationId: string, chat: { id: string, name?: string }) {
    if (!chat.id || chat.id === 'unknown')
      return
    const current = integrationById(integrationId)
    if (!current)
      return
    const existing = current.chats.find(entry => entry.id === chat.id)
    const now = nowIso()
    if (existing) {
      const nextName = chat.name && chat.name !== existing.name ? chat.name : existing.name
      if (nextName === existing.name && existing.lastSeenAt === now)
        return
      updateIntegration(integrationId, {
        chats: current.chats.map(entry => entry.id === chat.id ? { ...entry, name: nextName, lastSeenAt: now } : entry),
      })
      return
    }
    updateIntegration(integrationId, {
      chats: [...current.chats, {
        id: chat.id,
        name: chat.name || chat.id,
        selected: current.chatMode === 'all',
        prompt: '',
        lastSeenAt: now,
      }],
    })
  }

  function addChat(integrationId: string, chatId: string, chatName = '') {
    const id = chatId.trim()
    if (!id)
      return
    const current = integrationById(integrationId)
    if (!current || current.chats.some(entry => entry.id === id))
      return
    updateIntegration(integrationId, {
      chats: [...current.chats, {
        id,
        name: chatName.trim() || id,
        selected: current.chatMode === 'all',
        prompt: '',
        lastSeenAt: nowIso(),
      }],
    })
  }

  function updateChat(integrationId: string, chatId: string, patch: Partial<IntegrationChatRule>) {
    const current = integrationById(integrationId)
    if (!current)
      return
    updateIntegration(integrationId, {
      chats: current.chats.map(entry => entry.id === chatId ? { ...entry, ...patch, id: entry.id } : entry),
    })
  }

  function removeChat(integrationId: string, chatId: string) {
    const current = integrationById(integrationId)
    if (!current)
      return
    updateIntegration(integrationId, {
      chats: current.chats.filter(entry => entry.id !== chatId),
    })
  }

  function clearEvents() {
    events.value = []
  }

  async function syncWebhooks() {
    try {
      const info = await bridge?.syncWebhooks?.(webhookRegistrations.value)
      if (info)
        serverInfo.value = info
    }
    catch (error) {
      console.warn('[integrations] Failed to sync webhook configuration:', errorMessageFrom(error))
    }
  }

  function setServerInfo(info: IntegrationsServerInfo) {
    serverInfo.value = info
  }

  function setWhatsAppBridgeInfo(info: IntegrationsWhatsAppBridgeInfo) {
    whatsappBridge.value = info
  }

  function resolveModel(integration: IntegrationItem) {
    if (integration.providerId.trim() && integration.modelId.trim()) {
      return {
        providerId: integration.providerId.trim(),
        model: integration.modelId.trim(),
      }
    }
    return {
      providerId: consciousness.activeProvider,
      model: consciousness.activeModel,
    }
  }

  function pushEvent(event: IntegrationEvent) {
    events.value = [event, ...events.value].slice(0, MAX_EVENTS)
  }

  function markSeen(key: string): boolean {
    if (seen.has(key))
      return false
    seen.add(key)
    seenKeys.push(key)
    while (seenKeys.length > MAX_DEDUPE) {
      const oldest = seenKeys.shift()
      if (oldest)
        seen.delete(oldest)
    }
    return true
  }

  async function fetchMedia(message: NormalizedIncomingMessage): Promise<{ bytes: Uint8Array, mime: string, fileName: string } | undefined> {
    if (message.mediaBase64) {
      const dataUrl = parseDataUrl(message.mediaBase64)
      const bytes = decodeBase64(dataUrl?.base64 ?? message.mediaBase64)
      return {
        bytes,
        mime: message.mediaMimeType || dataUrl?.mime || 'application/octet-stream',
        fileName: message.fileName || (message.type === 'audio' ? 'audio.ogg' : 'arquivo'),
      }
    }

    if (!message.mediaUrl)
      return undefined

    if (message.mediaUrl.startsWith('data:')) {
      const dataUrl = parseDataUrl(message.mediaUrl)
      if (!dataUrl)
        return undefined
      return {
        bytes: decodeBase64(dataUrl.base64),
        mime: message.mediaMimeType || dataUrl.mime,
        fileName: message.fileName || (message.type === 'audio' ? 'audio.ogg' : 'arquivo'),
      }
    }

    if (!/^https?:\/\//i.test(message.mediaUrl))
      return undefined

    let base64 = ''
    let contentType = message.mediaMimeType
    if (bridge?.fetchResource) {
      const resource = await bridge.fetchResource(message.mediaUrl)
      base64 = resource.base64
      contentType = resource.contentType || contentType
    }
    else {
      const response = await fetch(message.mediaUrl)
      if (!response.ok)
        throw new Error(`HTTP ${response.status} ao baixar mídia`)
      const buffer = await response.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      let binary = ''
      for (const byte of bytes)
        binary += String.fromCharCode(byte)
      base64 = btoa(binary)
      contentType = response.headers.get('content-type') || contentType
    }

    return {
      bytes: decodeBase64(base64),
      mime: contentType || 'application/octet-stream',
      fileName: message.fileName || (message.type === 'audio' ? 'audio.ogg' : 'arquivo'),
    }
  }

  async function transcribeAudio(message: NormalizedIncomingMessage): Promise<string> {
    const media = await fetchMedia(message)
    if (!media)
      throw new Error('Áudio sem conteúdo para transcrever')
    const providerId = hearing.activeTranscriptionProvider
    if (!providerId)
      throw new Error('Nenhum provedor de transcrição configurado em Fala/Ouvir')
    const providerConfigValue = providerConfig.getProviderConfig(providerId) ?? {}
    const model = resolveTranscriptionModel(providerConfigValue)
    if (!model)
      throw new Error('Nenhum modelo de transcrição selecionado')
    const provider = await providersStore.getProviderInstance<TranscriptionProvider>(providerId)
    const options = resolveHearingOptions(providerConfigValue)
    const fileBytes = new Uint8Array(media.bytes)
    const file = new File([fileBytes.buffer], media.fileName, { type: media.mime || 'audio/ogg' })
    const response = await generateTranscription(provider.transcription(model, options), {
      audio: file,
      fileName: file.name,
      language: typeof options.language === 'string' ? options.language : undefined,
      providerOptions: {
        transcriptions: {
          prompt: typeof options.prompt === 'string' ? options.prompt : undefined,
        },
      },
    })
    return typeof response.text === 'string' ? response.text.trim() : ''
  }

  function resolveTranscriptionModel(config: Record<string, unknown>) {
    const fromHearing = hearing.activeTranscriptionModel?.trim()
    if (fromHearing)
      return fromHearing
    return typeof config.model === 'string' ? config.model.trim() : ''
  }

  function resolveHearingOptions(config: Record<string, unknown>) {
    const language = typeof config.language === 'string' && config.language.trim() ? config.language.trim() : 'pt'
    const prompt = typeof config.prompt === 'string' ? config.prompt.trim() : ''
    return { language, prompt }
  }

  async function describeImage(message: NormalizedIncomingMessage): Promise<string> {
    if (!vision.enabled || !vision.activeProvider || !vision.activeModel)
      return ''
    let dataUrl = ''
    if (message.mediaUrl?.startsWith('data:')) {
      dataUrl = message.mediaUrl
    }
    else {
      const media = await fetchMedia(message)
      if (!media)
        return ''
      let binary = ''
      for (const byte of media.bytes)
        binary += String.fromCharCode(byte)
      dataUrl = `data:${media.mime || 'image/jpeg'};base64,${btoa(binary)}`
    }
    return await runVisionInference({
      imageDataUrl: dataUrl,
      workloadId: 'tool:image',
    })
  }

  async function extractDocumentText(message: NormalizedIncomingMessage): Promise<string> {
    const media = await fetchMedia(message)
    if (!media)
      return ''
    const lowerName = media.fileName.toLowerCase()
    const textLike = media.mime.startsWith('text/')
      || media.mime.includes('json')
      || media.mime.includes('xml')
      || media.mime.includes('csv')
      || media.mime.includes('markdown')
      || /\.(?:txt|md|csv|json|xml|log|yaml|yml)$/.test(lowerName)
    if (!textLike)
      return ''
    const text = new TextDecoder().decode(media.bytes)
    return truncateText(text.trim(), 8000)
  }

  async function buildContent(message: NormalizedIncomingMessage) {
    const parts: string[] = []
    const text = message.text.trim()

    if (message.type === 'audio') {
      let transcript = text
      if (!transcript) {
        try {
          transcript = await transcribeAudio(message)
        }
        catch (error) {
          parts.push(`Áudio recebido, mas não foi possível transcrever: ${errorMessageFrom(error) ?? 'erro desconhecido'}.`)
        }
      }
      if (transcript)
        parts.push(`Transcrição do áudio: ${transcript}`)
      else if (!parts.length)
        parts.push('Áudio recebido sem transcrição disponível.')
    }
    else if (message.type === 'image') {
      if (text)
        parts.push(`Legenda: ${text}`)
      try {
        const description = await describeImage(message)
        if (description)
          parts.push(`Descrição da imagem: ${description}`)
      }
      catch (error) {
        parts.push(`Imagem recebida, mas não foi possível descrevê-la: ${errorMessageFrom(error) ?? 'erro desconhecido'}.`)
      }
      if (!parts.length)
        parts.push(`Imagem recebida${message.fileName ? ` (${message.fileName})` : ''}.`)
    }
    else if (message.type === 'document') {
      if (text)
        parts.push(`Texto/caption: ${text}`)
      try {
        const documentText = await extractDocumentText(message)
        if (documentText)
          parts.push(`Conteúdo do documento:\n${documentText}`)
        else
          parts.push(`Documento recebido${message.fileName ? ` (${message.fileName})` : ''}${message.mediaMimeType ? ` [${message.mediaMimeType}]` : ''}.`)
      }
      catch (error) {
        parts.push(`Documento recebido${message.fileName ? ` (${message.fileName})` : ''}, mas não foi possível ler o conteúdo: ${errorMessageFrom(error) ?? 'erro desconhecido'}.`)
      }
    }
    else if (message.type === 'video') {
      if (text)
        parts.push(`Legenda do vídeo: ${text}`)
      parts.push(`Vídeo recebido${message.fileName ? ` (${message.fileName})` : ''}.`)
    }
    else {
      parts.push(text || '(mensagem sem texto)')
    }

    if (message.mediaUrl && !message.mediaUrl.startsWith('data:'))
      parts.push(`URL da mídia: ${message.mediaUrl}`)
    if (message.fileName && !parts.some(part => part.includes(message.fileName)))
      parts.push(`Arquivo: ${message.fileName}`)

    return parts.join('\n').trim() || text || '(mensagem sem conteúdo textual)'
  }

  async function processMessage(integration: IntegrationItem, message: NormalizedIncomingMessage, envelope: IntegrationWebhookEnvelope) {
    if (!integration.enabled || message.fromMe)
      return
    if (message.chatId && message.chatId !== 'unknown')
      rememberChat(integration.id, { id: message.chatId, name: message.chatName })

    const current = integrationById(integration.id)
    if (!current || !current.enabled)
      return
    if (!isChatAllowed(current, message.chatId))
      return

    const key = messageKey(current.id, message)
    if (!markSeen(key))
      return

    const eventId = envelope.eventId || nanoid(12)
    const receivedAt = message.timestamp || envelope.receivedAt || nowIso()
    const chatRule = findChatRule(current, message.chatId)
    processing.value += 1

    try {
      const content = await buildContent(message)
      const recipe = getIntegrationRecipe(current.recipeId)
      const model = resolveModel(current)
      if (!model.providerId || !model.model)
        throw new Error('Nenhum modelo de chat configurado (global ou na integração).')

      const ownerIdentity = [current.ownerName, current.ownerIds].filter(part => part.trim()).join(' — ') || 'não informado'
      const mentionedOwner = isOwnerMentioned(current, message) ? 'sim' : 'não'
      const raw = (() => {
        try {
          return truncateText(JSON.stringify(message.raw), 3000)
        }
        catch {
          return '[não serializável]'
        }
      })()
      const systemText = promptOverrides.resolve('integrations.system', {
        integrationName: current.name,
        kind: current.kind === 'whatsapp' ? 'WhatsApp' : 'Webhook/API',
        recipeTitle: recipe.title,
        recipePrompt: recipe.systemPrompt,
        generalPrompt: current.generalPrompt.trim() || '(sem instruções gerais)',
        chatPrompt: chatRule?.prompt.trim() || '(sem instruções específicas deste chat)',
        ownerIdentity,
      })
      const userText = promptOverrides.resolve('integrations.event', {
        integrationName: current.name,
        chat: `${message.chatName} (${message.chatId})${message.isGroup ? ' [grupo]' : ''}`,
        sender: `${message.senderName} (${message.senderId || 'id desconhecido'})`,
        messageType: message.type,
        receivedAt,
        mentions: message.mentions.length ? message.mentions.join(', ') : 'nenhuma',
        mentionedOwner,
        content,
        raw,
      })
      if (!systemText.trim() || !userText.trim())
        throw new Error('Os prompts de integração estão desativados. Restaure os prompts em Configurações → Prompts.')

      const turns = [
        { id: `integration-system-${eventId}`, type: 'system' as const, authority: 'system' as const, content: [{ type: 'text' as const, text: systemText }] },
        { id: `integration-event-${eventId}`, type: 'user' as const, content: [{ type: 'text' as const, text: userText }] },
      ]
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(new Error('Tempo esgotado ao processar a mensagem.')), PROCESS_TIMEOUT_MS)
      let reply = ''
      try {
        reply = await generateText({ providerId: model.providerId, model: model.model, maxTokens: 900 })({ turns }, controller.signal)
      }
      finally {
        clearTimeout(timeout)
      }

      const result = reply.trim()
      const ignored = isIgnoreOutput(result)
      let deliveryError: string | undefined

      if (!ignored) {
        await bridge?.notify?.({
          title: current.name,
          body: truncateText(result, 600),
        }).catch((error) => {
          deliveryError = errorMessageFrom(error) ?? 'Falha ao exibir notificação'
        })

        const responseUrl = current.responseWebhookUrl.trim()
        if (responseUrl) {
          try {
            const delivery = await bridge?.postWebhook?.({
              url: responseUrl,
              token: current.responseWebhookToken.trim() || undefined,
              payload: {
                integrationId: current.id,
                integrationName: current.name,
                eventId,
                chatId: message.chatId,
                chatName: message.chatName,
                senderId: message.senderId,
                senderName: message.senderName,
                messageId: message.messageId,
                messageType: message.type,
                receivedAt,
                result,
              },
            })
            if (delivery && !delivery.ok)
              deliveryError = delivery.error || `Webhook de saída respondeu HTTP ${delivery.status ?? 'erro'}`
          }
          catch (error) {
            deliveryError = errorMessageFrom(error) ?? 'Falha ao enviar o webhook de saída'
          }
        }
      }

      pushEvent({
        id: eventId,
        integrationId: current.id,
        integrationName: current.name,
        chatId: message.chatId,
        chatName: message.chatName,
        senderName: message.senderName || message.senderId,
        messageType: message.type,
        receivedAt,
        processedAt: nowIso(),
        result: ignored ? '' : result,
        status: ignored ? 'ignored' : 'answered',
        ...(deliveryError ? { error: deliveryError } : {}),
      })
    }
    catch (error) {
      const messageText = errorMessageFrom(error) ?? 'Erro desconhecido'
      pushEvent({
        id: eventId,
        integrationId: current.id,
        integrationName: current.name,
        chatId: message.chatId,
        chatName: message.chatName,
        senderName: message.senderName || message.senderId,
        messageType: message.type,
        receivedAt,
        processedAt: nowIso(),
        result: '',
        status: 'error',
        error: messageText,
      })
      await bridge?.notify?.({
        title: current.name,
        body: `Falha ao processar mensagem: ${truncateText(messageText, 300)}`,
      }).catch(() => {})
    }
    finally {
      processing.value = Math.max(0, processing.value - 1)
    }
  }

  function enqueue(integrationId: string, task: () => Promise<void>) {
    const previous = chains.get(integrationId) ?? Promise.resolve()
    const next = previous.then(task, task).catch((error) => {
      console.warn('[integrations] Failed to process incoming webhook:', errorMessageFrom(error))
    })
    chains.set(integrationId, next)
    void next.finally(() => {
      if (chains.get(integrationId) === next)
        chains.delete(integrationId)
    })
    return next
  }

  async function handleIncomingWebhook(envelope: IntegrationWebhookEnvelope) {
    const integration = integrationById(envelope.integrationId)
    if (!integration?.enabled)
      return
    const messages = normalizeWebhookPayload(envelope.payload)
    if (!messages.length)
      return
    await enqueue(envelope.integrationId, async () => {
      for (const message of messages) {
        const latest = integrationById(envelope.integrationId)
        if (!latest?.enabled)
          continue
        await processMessage(latest, message, envelope)
      }
    })
  }

  function resetState() {
    items.reset()
    events.reset()
  }

  return {
    items,
    events,
    integrations,
    configured,
    processing,
    serverInfo,
    whatsappBridge,
    webhookRegistrations,

    integrationById,
    webhookUrl,
    createIntegration,
    updateIntegration,
    removeIntegration,
    regenerateToken,
    rememberChat,
    addChat,
    updateChat,
    removeChat,
    clearEvents,
    syncWebhooks,
    setServerInfo,
    setWhatsAppBridgeInfo,
    resolveModel,
    handleIncomingWebhook,
    resetState,
  }
})
