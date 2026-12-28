import type { TranscriptionProvider } from '@proj-airi/provider-inference'

import type { NormalizedIncomingMessage } from '../../libs/whatsapp/payload'
import type {
  IntegrationsServerInfo,
  WhatsAppBridge,
  WhatsAppBridgeInfo,
  WhatsAppChat,
  WhatsAppEvent,
  WhatsAppSelectedChat,
  WhatsAppWebhookEnvelope,
  WhatsAppWebhookRegistration,
} from '../../libs/whatsapp/types'

import { errorMessageFrom } from '@moeru/std'
import { defineProfileSetting, useProfileSetting } from '@proj-airi/stage-shared/storage'
import { generateTranscription } from '@xsai/audio'
import { nanoid } from 'nanoid'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'

import { useTextGeneration } from '../../composables/text-generation'
import { useVisionInference } from '../../composables/vision/use-vision-inference'
import { extractMessageText } from '../../libs/chat-sync'
import { isIgnoreOutput, normalizeWebhookPayload, truncateText } from '../../libs/whatsapp/payload'
import { useCharacterRuntimeConfig } from '../character/runtime-config'
import { useChatStore } from '../chat'
import { useChatSessionStore } from '../chat/session-store'
import { usePromptOverridesStore } from '../prompts'
import { useProviderConfigStore } from '../providers/config'
import { useProviderStore } from '../providers/provider'
import { useConsciousnessStore } from './consciousness'
import { useHearingStore } from './hearing'
import { useVisionStore } from './vision/store'

defineProfileSetting('whatsapp', 'enabled', { syncGroup: 'preferences' })
defineProfileSetting('whatsapp', 'token', { syncGroup: 'preferences', secret: true })
defineProfileSetting('whatsapp', 'prompt', { syncGroup: 'preferences' })
defineProfileSetting('whatsapp', 'chats', { syncGroup: 'preferences' })
defineProfileSetting('whatsapp', 'events', { syncGroup: 'none' })
defineProfileSetting('whatsapp', 'active-provider', { syncGroup: 'preferences' })
defineProfileSetting('whatsapp', 'active-model', { syncGroup: 'preferences' })
defineProfileSetting('whatsapp', 'active-custom-model', { syncGroup: 'preferences' })

const MODULE_ID = 'whatsapp'
const DEFAULT_HOST = '127.0.0.1'
const DEFAULT_PORT = 8788
const MAX_EVENTS = 100
const MAX_DEDUPE = 500
const PROCESS_TIMEOUT_MS = 120_000

let bridge: WhatsAppBridge | undefined

export function setWhatsAppBridge(next: WhatsAppBridge | undefined) {
  bridge = next
}

export function getWhatsAppBridge() {
  return bridge
}

function nowIso() {
  return new Date().toISOString()
}

function createToken() {
  return nanoid(40)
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

function displayChatName(message: Pick<NormalizedIncomingMessage, 'chatName' | 'isGroup'>) {
  return message.chatName?.trim() || (message.isGroup ? 'Grupo sem nome' : 'Contato sem nome')
}

function displaySenderName(message: Pick<NormalizedIncomingMessage, 'senderName'>) {
  return message.senderName?.trim() || 'Remetente'
}

function formatConversationHistory(messages: NormalizedIncomingMessage['recentMessages']) {
  const items = (messages ?? []).slice(-20)
  if (!items.length)
    return '(nenhuma mensagem recente disponível)'
  return items.map((item) => {
    const speaker = item.fromMe
      ? `${item.senderName?.trim() || 'Dono'} (dono)`
      : (item.senderName?.trim() || 'Remetente')
    const typeTag = item.type && item.type !== 'text' ? ` [${item.type}]` : ''
    const body = item.text?.trim()
      ? item.text.trim().replace(/\s+/g, ' ')
      : `[${item.type || 'mensagem'}]`
    return `- ${speaker}${typeTag}: ${body}`
  }).join('\n')
}

function messageKey(message: NormalizedIncomingMessage) {
  return `whatsapp:${message.messageId || `${message.chatId}:${message.senderId}:${message.text}:${message.timestamp ?? ''}`}`
}

export const useWhatsAppStore = defineStore('whatsapp', () => {
  const persistenceOptions = { listenToChanges: false }

  const enabled = useProfileSetting<boolean>('whatsapp.enabled', true, persistenceOptions)
  const token = useProfileSetting<string>('whatsapp.token', '', persistenceOptions)
  const prompt = useProfileSetting<string>('whatsapp.prompt', '', persistenceOptions)
  const selectedChats = useProfileSetting<WhatsAppSelectedChat[]>('whatsapp.chats', [], persistenceOptions)
  const events = useProfileSetting<WhatsAppEvent[]>('whatsapp.events', [])
  const activeProvider = useProfileSetting<string>('whatsapp.active-provider', '', persistenceOptions)
  const activeModel = useProfileSetting<string>('whatsapp.active-model', '', persistenceOptions)
  const activeCustomModelName = useProfileSetting<string>('whatsapp.active-custom-model', '', persistenceOptions)
  const modelSearchQuery = ref('')

  const serverInfo = ref<IntegrationsServerInfo>({
    host: DEFAULT_HOST,
    port: DEFAULT_PORT,
    baseUrl: `http://${DEFAULT_HOST}:${DEFAULT_PORT}`,
  })
  const whatsappBridge = ref<WhatsAppBridgeInfo>({ url: 'http://127.0.0.1:8790', available: false })
  const availableChats = ref<WhatsAppChat[]>([])
  const isLoadingChats = ref(false)
  const chatsError = ref('')
  const processing = ref(0)

  const providersStore = useProviderStore()
  const providerConfig = useProviderConfigStore()
  const hearing = useHearingStore()
  const vision = useVisionStore()
  const promptOverrides = usePromptOverridesStore()
  const { runVisionInference } = useVisionInference()
  const consciousness = useConsciousnessStore()

  if (!activeProvider.value && consciousness.activeProvider) {
    const provider = consciousness.activeProvider
    const model = consciousness.activeModel
    activeProvider.value = provider
    if (model)
      activeModel.value = model
  }

  const chains = new Map<string, Promise<void>>()
  const seenKeys: string[] = []
  const seen = new Set<string>()

  const configured = computed(() => enabled.value && !!activeProvider.value && !!activeModel.value)
  const supportsModelListing = computed(() => providersStore.offersModelList(activeProvider.value))
  const providerModels = computed(() => providersStore.getModelsForProvider(activeProvider.value))
  const isLoadingActiveProviderModels = computed(() => providersStore.isLoadingModels[activeProvider.value] || false)
  const activeProviderModelError = computed(() => providersStore.modelLoadError[activeProvider.value] || null)
  const filteredModels = computed(() => {
    const query = modelSearchQuery.value.toLowerCase().trim()
    if (!query)
      return providerModels.value
    return providerModels.value.filter(model =>
      model.name.toLowerCase().includes(query)
      || model.id.toLowerCase().includes(query)
      || (model.description && model.description.toLowerCase().includes(query)),
    )
  })

  const webhookRegistration = computed<WhatsAppWebhookRegistration>(() => ({
    id: MODULE_ID,
    token: token.value,
    enabled: enabled.value,
    kind: 'whatsapp',
  }))

  const chatsForSelection = computed<WhatsAppChat[]>(() => {
    const fetched = availableChats.value
    const knownIds = new Set(fetched.map(chat => chat.id))
    const stored = (selectedChats.value ?? [])
      .filter(chat => chat?.id && !knownIds.has(chat.id))
      .map(chat => ({ id: chat.id, name: chat.name || '', isGroup: Boolean(chat.isGroup) }))
    return [...fetched, ...stored]
  })

  watch(activeProvider, (provider, oldProvider) => {
    if (provider === oldProvider)
      return
    activeModel.value = ''
    activeCustomModelName.value = ''
  }, { flush: 'sync' })

  function ensureToken() {
    if (!token.value)
      token.value = createToken()
    return token.value
  }

  function isChatSelected(chatId: string) {
    return (selectedChats.value ?? []).some(chat => chat.id === chatId)
  }

  function setChatSelected(chat: WhatsAppChat, selected: boolean) {
    const current = selectedChats.value ?? []
    if (!selected) {
      selectedChats.value = current.filter(item => item.id !== chat.id)
      return
    }
    const existing = current.find(item => item.id === chat.id)
    if (existing) {
      if (existing.name !== chat.name || existing.isGroup !== chat.isGroup) {
        selectedChats.value = current.map(item => item.id === chat.id
          ? { id: chat.id, name: chat.name || '', isGroup: Boolean(chat.isGroup) }
          : item)
      }
      return
    }
    selectedChats.value = [...current, { id: chat.id, name: chat.name || '', isGroup: Boolean(chat.isGroup) }]
  }

  function updateSelectedChatName(chatId: string, name: string, isGroup: boolean) {
    const nextName = name.trim()
    if (!nextName || nextName === 'Grupo' || nextName === 'Contato' || nextName === 'Grupo sem nome' || nextName === 'Contato sem nome')
      return
    const current = selectedChats.value ?? []
    if (!current.some(item => item.id === chatId))
      return
    if (current.some(item => item.id === chatId && item.name === nextName && item.isGroup === isGroup))
      return
    selectedChats.value = current.map(item => item.id === chatId ? { ...item, name: nextName, isGroup } : item)
  }

  async function refreshChats() {
    if (!whatsappBridge.value.available) {
      availableChats.value = []
      return
    }
    isLoadingChats.value = true
    chatsError.value = ''
    try {
      const response = await fetch(`${whatsappBridge.value.url.replace(/\/+$/, '')}/chats`, { cache: 'no-store' })
      if (!response.ok)
        throw new Error(`HTTP ${response.status}`)
      const body = await response.json() as { chats?: WhatsAppChat[] }
      availableChats.value = Array.isArray(body.chats)
        ? body.chats
            .filter(chat => chat && typeof chat.id === 'string' && chat.id.trim())
            .map(chat => ({
              id: chat.id,
              name: typeof chat.name === 'string' ? chat.name.trim() : '',
              isGroup: Boolean(chat.isGroup),
              ...(chat.lastSeenAt ? { lastSeenAt: chat.lastSeenAt } : {}),
            }))
        : []
    }
    catch (error) {
      chatsError.value = errorMessageFrom(error) ?? 'Falha ao carregar chats'
    }
    finally {
      isLoadingChats.value = false
    }
  }

  async function loadModelsForProvider(provider: string) {
    if (provider && providersStore.supportsModelListing(provider))
      await providersStore.fetchModelsForProvider(provider)
  }

  async function getModelsForProvider(provider: string) {
    if (!providersStore.supportsModelListing(provider))
      return []
    const status = providersStore.modelListStatus(provider)
    if (status === 'idle' || status === 'loading')
      await loadModelsForProvider(provider)
    return providersStore.getModelsForProvider(provider)
  }

  function resetModelSelection() {
    activeModel.value = ''
    activeCustomModelName.value = ''
    modelSearchQuery.value = ''
  }

  async function syncWebhooks() {
    ensureToken()
    try {
      const info = await bridge?.syncWebhooks?.([webhookRegistration.value])
      if (info)
        serverInfo.value = info
    }
    catch (error) {
      console.warn('[whatsapp] Failed to sync webhook configuration:', errorMessageFrom(error))
    }
  }

  function setServerInfo(info: IntegrationsServerInfo) {
    serverInfo.value = info
  }

  function setWhatsAppBridgeInfo(info: WhatsAppBridgeInfo) {
    whatsappBridge.value = info
  }

  function resolveModel() {
    const runtimeConfig = useCharacterRuntimeConfig()
    const card = runtimeConfig.resolveStageCharacter()?.card
    const own = card?.extensions?.airi?.modules?.whatsapp
    const globalProvider = activeProvider.value.trim()
    const globalModel = activeModel.value.trim()

    if (own && (own.provider?.trim() || own.model?.trim())) {
      const providerId = own.provider?.trim() || globalProvider
      const model = own.model?.trim() || (providerId === globalProvider ? globalModel : '')
      return { providerId, model }
    }
    return { providerId: globalProvider, model: globalModel }
  }

  function pushEvent(event: WhatsAppEvent) {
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

    if (message.fileName && !parts.some(part => part.includes(message.fileName)))
      parts.push(`Arquivo: ${message.fileName}`)

    return parts.join('\n').trim() || text || '(mensagem sem conteúdo textual)'
  }

  async function processMessage(message: NormalizedIncomingMessage, envelope: WhatsAppWebhookEnvelope) {
    if (!enabled.value || message.fromMe)
      return
    if (!prompt.value.trim())
      return
    if (!isChatSelected(message.chatId))
      return

    const key = messageKey(message)
    if (!markSeen(key))
      return

    const chatName = displayChatName(message)
    const senderName = displaySenderName(message)
    updateSelectedChatName(message.chatId, chatName, message.isGroup)

    const eventId = envelope.eventId || nanoid(12)
    const receivedAt = message.timestamp || envelope.receivedAt || nowIso()
    processing.value += 1

    try {
      const content = await buildContent(message)
      const model = resolveModel()
      if (!model.providerId || !model.model)
        throw new Error('Nenhum modelo configurado no módulo WhatsApp (ou no personagem ativo).')

      const chatType = message.isGroup ? 'grupo' : 'individual'
      const ownerName = message.ownerName?.trim() || 'Dono'
      const history = formatConversationHistory(message.recentMessages)
      const systemText = promptOverrides.resolve('whatsapp.system', {
        prompt: prompt.value.trim(),
        ownerName,
      })
      const messageText = promptOverrides.resolve('whatsapp.message', {
        chat: chatName,
        chatType,
        sender: senderName,
        messageType: message.type,
        receivedAt,
        ownerName,
        history,
        content,
      })
      if (!systemText.trim() || !messageText.trim())
        throw new Error('Os prompts do WhatsApp estão desativados. Restaure os prompts em Configurações → Prompts.')

      // O modelo do módulo primeiro só decide se a mensagem ativa a IA e produz o relatório de fundo.
      const turns = [
        { id: `whatsapp-system-${eventId}`, type: 'system' as const, authority: 'system' as const, content: [{ type: 'text' as const, text: systemText }] },
        { id: `whatsapp-message-${eventId}`, type: 'user' as const, content: [{ type: 'text' as const, text: messageText }] },
      ]
      const { generateText } = useTextGeneration()
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(new Error('Tempo esgotado ao avaliar a mensagem.')), PROCESS_TIMEOUT_MS)
      let evaluation = ''
      try {
        evaluation = (await generateText({ providerId: model.providerId, model: model.model, maxTokens: 1024, temperature: 0, reasoning: 'disabled' })({ turns }, controller.signal)).trim()
      }
      finally {
        clearTimeout(timeout)
      }

      const activated = evaluation.length > 0 && !isIgnoreOutput(evaluation)
      if (!activated) {
        pushEvent({
          id: eventId,
          chatName,
          isGroup: message.isGroup,
          senderName,
          messageType: message.type,
          receivedAt,
          processedAt: nowIso(),
          result: '',
          status: 'ignored',
        })
        return
      }

      const reportText = promptOverrides.resolve('whatsapp.report', {
        chat: chatName,
        chatType,
        sender: senderName,
        messageType: message.type,
        receivedAt,
        report: evaluation,
      })
      if (!reportText.trim())
        throw new Error('O prompt de relatório do WhatsApp está desativado. Restaure os prompts em Configurações → Prompts.')

      const backgroundText = promptOverrides.resolve('whatsapp.background', {
        chat: chatName,
        chatType,
        sender: senderName,
        messageType: message.type,
        receivedAt,
        ownerName,
        history,
      })

      const chat = useChatStore()
      const chatSession = useChatSessionStore()
      const sessionId = chatSession.activeSessionId
      if (!sessionId || !await chatSession.loadSession(sessionId))
        throw new Error('Nenhuma conversa ativa no chat da IA para receber a mensagem do WhatsApp.')

      // O relatório entra como aviso e o modelo normal do chat (personagem) gera a resposta ao dono.
      const receipt = await chat.notifyConversation(sessionId, {
        source: 'WhatsApp',
        messageId: `whatsapp:${eventId}`,
        text: reportText,
        ...(backgroundText.trim() ? { systemPromptSupplement: backgroundText } : {}),
      }, { waitForCompletion: true })
      if (!receipt)
        throw new Error('A conversa ativa do chat da IA não aceitou o aviso do WhatsApp.')

      const reply = await chat.replyOf(receipt)
      if (reply?.role === 'error')
        throw new Error(reply.content)
      const result = reply ? extractMessageText(reply).trim() : ''
      const ignored = !result || isIgnoreOutput(result)
      if (!ignored) {
        await bridge?.notify?.({
          title: `WhatsApp · ${chatName}`,
          body: truncateText(result, 600),
        }).catch(() => {})
      }

      pushEvent({
        id: eventId,
        chatName,
        isGroup: message.isGroup,
        senderName,
        messageType: message.type,
        receivedAt,
        processedAt: nowIso(),
        result: ignored ? '' : result,
        status: ignored ? 'ignored' : 'answered',
      })
    }
    catch (error) {
      const messageText = errorMessageFrom(error) ?? 'Erro desconhecido'
      pushEvent({
        id: eventId,
        chatName,
        isGroup: message.isGroup,
        senderName,
        messageType: message.type,
        receivedAt,
        processedAt: nowIso(),
        result: '',
        status: 'error',
        error: messageText,
      })
      await bridge?.notify?.({
        title: 'WhatsApp',
        body: `Falha ao processar mensagem: ${truncateText(messageText, 300)}`,
      }).catch(() => {})
    }
    finally {
      processing.value = Math.max(0, processing.value - 1)
    }
  }

  function enqueue(task: () => Promise<void>) {
    const previous = chains.get(MODULE_ID) ?? Promise.resolve()
    const next = previous.then(task, task).catch((error) => {
      console.warn('[whatsapp] Failed to process incoming message:', errorMessageFrom(error))
    })
    chains.set(MODULE_ID, next)
    void next.finally(() => {
      if (chains.get(MODULE_ID) === next)
        chains.delete(MODULE_ID)
    })
    return next
  }

  async function handleIncomingWebhook(envelope: WhatsAppWebhookEnvelope) {
    if (!enabled.value || !prompt.value.trim())
      return
    const messages = normalizeWebhookPayload(envelope.payload)
    if (!messages.length)
      return
    await enqueue(async () => {
      for (const message of messages) {
        if (!enabled.value || !prompt.value.trim())
          continue
        await processMessage(message, envelope)
      }
    })
  }

  function clearEvents() {
    events.value = []
  }

  function resetState() {
    selectedChats.reset()
    events.reset()
    prompt.reset()
    activeProvider.reset()
    activeModel.reset()
    activeCustomModelName.reset()
    enabled.reset()
    token.reset()
  }

  return {
    enabled,
    token,
    prompt,
    selectedChats,
    events,
    activeProvider,
    activeModel,
    customModelName: activeCustomModelName,
    modelSearchQuery,
    configured,
    supportsModelListing,
    providerModels,
    isLoadingActiveProviderModels,
    activeProviderModelError,
    filteredModels,
    processing,
    serverInfo,
    whatsappBridge,
    availableChats,
    chatsForSelection,
    isLoadingChats,
    chatsError,
    webhookRegistration,

    ensureToken,
    loadModelsForProvider,
    getModelsForProvider,
    resetModelSelection,
    refreshChats,
    isChatSelected,
    setChatSelected,
    syncWebhooks,
    setServerInfo,
    setWhatsAppBridgeInfo,
    resolveModel,
    clearEvents,
    handleIncomingWebhook,
    resetState,
  }
})
