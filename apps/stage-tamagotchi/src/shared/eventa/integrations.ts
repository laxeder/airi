import type { IntegrationsServerInfo, WhatsAppBridgeInfo, WhatsAppWebhookRegistration } from '@proj-airi/stage-ui/libs/whatsapp/types'

import { defineEventa, defineInvokeEventa } from '@moeru/eventa'

export type { IntegrationsServerInfo, WhatsAppBridgeInfo, WhatsAppWebhookRegistration }

export interface IntegrationWebhookReceivedPayload {
  integrationId: string
  eventId: string
  receivedAt: string
  payload: unknown
}

export interface IntegrationNotifyPayload {
  title: string
  body: string
}

export interface IntegrationFetchResourcePayload {
  url: string
}

export interface IntegrationFetchResourceResult {
  contentType?: string
  base64: string
}

export const integrationWebhookReceived = defineEventa<IntegrationWebhookReceivedPayload>('eventa:event:integrations:webhook-received')
export const integrationsSetWebhooks = defineInvokeEventa<IntegrationsServerInfo, WhatsAppWebhookRegistration[]>('eventa:invoke:integrations:set-webhooks')
export const integrationsGetServerInfo = defineInvokeEventa<IntegrationsServerInfo>('eventa:invoke:integrations:get-server-info')
export const integrationsNotify = defineInvokeEventa<void, IntegrationNotifyPayload>('eventa:invoke:integrations:notify')
export const integrationsFetchResource = defineInvokeEventa<IntegrationFetchResourceResult, IntegrationFetchResourcePayload>('eventa:invoke:integrations:fetch-resource')
export const integrationsGetWhatsAppBridgeInfo = defineInvokeEventa<WhatsAppBridgeInfo>('eventa:invoke:integrations:get-whatsapp-bridge-info')
