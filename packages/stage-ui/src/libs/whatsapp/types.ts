export interface WhatsAppHistoryMessage {
  messageId?: string
  senderName: string
  fromMe: boolean
  type: string
  text: string
  timestamp?: string
}

export interface WhatsAppChat {
  id: string
  name: string
  isGroup: boolean
  lastSeenAt?: string
}

export interface WhatsAppSelectedChat {
  id: string
  name: string
  isGroup: boolean
}

export type WhatsAppEventStatus = 'answered' | 'ignored' | 'error'

export interface WhatsAppEvent {
  id: string
  chatName: string
  isGroup: boolean
  senderName: string
  messageType: string
  receivedAt: string
  processedAt?: string
  result: string
  status: WhatsAppEventStatus
  error?: string
}

export interface WhatsAppWebhookRegistration {
  id: string
  token: string
  enabled: boolean
  kind?: 'whatsapp'
}

export interface WhatsAppBridgeInfo {
  url: string
  available: boolean
}

export interface IntegrationsServerInfo {
  host: string
  port: number
  baseUrl: string
}

export interface WhatsAppWebhookEnvelope {
  integrationId: string
  eventId: string
  receivedAt: string
  payload: unknown
}

export interface WhatsAppBridge {
  syncWebhooks?: (items: WhatsAppWebhookRegistration[]) => Promise<IntegrationsServerInfo | undefined>
  notify?: (payload: { title: string, body: string }) => Promise<void>
  fetchResource?: (url: string) => Promise<{ contentType?: string, base64: string }>
}
