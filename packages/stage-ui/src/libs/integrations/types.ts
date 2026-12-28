export type IntegrationKind = 'whatsapp' | 'webhook'

export type IntegrationRecipeId = 'mention-watcher' | 'reply-helper' | 'summarize' | 'extract-tasks' | 'custom'

export type IntegrationChatMode = 'all' | 'selected'

export interface IntegrationChatRule {
  id: string
  name: string
  selected: boolean
  prompt: string
  lastSeenAt?: string
}

export interface IntegrationItem {
  id: string
  name: string
  kind: IntegrationKind
  enabled: boolean
  token: string
  recipeId: IntegrationRecipeId
  generalPrompt: string
  providerId: string
  modelId: string
  chatMode: IntegrationChatMode
  chats: IntegrationChatRule[]
  ownerName: string
  ownerIds: string
  responseWebhookUrl: string
  responseWebhookToken: string
  createdAt: string
  updatedAt: string
}

export type IntegrationEventStatus = 'answered' | 'ignored' | 'error'

export interface IntegrationEvent {
  id: string
  integrationId: string
  integrationName: string
  chatId: string
  chatName: string
  senderName: string
  messageType: string
  receivedAt: string
  processedAt?: string
  result: string
  status: IntegrationEventStatus
  error?: string
}

export interface IntegrationWebhookRegistration {
  id: string
  token: string
  enabled: boolean
  kind?: IntegrationKind
}

export interface IntegrationsWhatsAppBridgeInfo {
  url: string
  available: boolean
}

export interface IntegrationsServerInfo {
  host: string
  port: number
  baseUrl: string
}

export interface IntegrationWebhookEnvelope {
  integrationId: string
  eventId: string
  receivedAt: string
  payload: unknown
}

export interface IntegrationsBridge {
  syncWebhooks?: (items: IntegrationWebhookRegistration[]) => Promise<IntegrationsServerInfo | undefined>
  notify?: (payload: { title: string, body: string }) => Promise<void>
  postWebhook?: (payload: { url: string, token?: string, payload: unknown }) => Promise<{ ok: boolean, status?: number, error?: string }>
  fetchResource?: (url: string) => Promise<{ contentType?: string, base64: string }>
}
