import type { IntegrationsServerInfo, IntegrationsWhatsAppBridgeInfo, IntegrationWebhookRegistration } from '@proj-airi/stage-ui/libs/integrations/types'

import { defineEventa, defineInvokeEventa } from '@moeru/eventa'

export type { IntegrationsServerInfo, IntegrationsWhatsAppBridgeInfo, IntegrationWebhookRegistration }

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

export interface IntegrationPostWebhookPayload {
  url: string
  token?: string
  payload: unknown
}

export interface IntegrationPostWebhookResult {
  ok: boolean
  status?: number
  error?: string
}

export interface IntegrationFetchResourcePayload {
  url: string
}

export interface IntegrationFetchResourceResult {
  contentType?: string
  base64: string
}

export const integrationWebhookReceived = defineEventa<IntegrationWebhookReceivedPayload>('eventa:event:integrations:webhook-received')
export const integrationsSetWebhooks = defineInvokeEventa<IntegrationsServerInfo, IntegrationWebhookRegistration[]>('eventa:invoke:integrations:set-webhooks')
export const integrationsGetServerInfo = defineInvokeEventa<IntegrationsServerInfo>('eventa:invoke:integrations:get-server-info')
export const integrationsNotify = defineInvokeEventa<void, IntegrationNotifyPayload>('eventa:invoke:integrations:notify')
export const integrationsPostWebhook = defineInvokeEventa<IntegrationPostWebhookResult, IntegrationPostWebhookPayload>('eventa:invoke:integrations:post-webhook')
export const integrationsFetchResource = defineInvokeEventa<IntegrationFetchResourceResult, IntegrationFetchResourcePayload>('eventa:invoke:integrations:fetch-resource')
export const integrationsGetWhatsAppBridgeInfo = defineInvokeEventa<IntegrationsWhatsAppBridgeInfo>('eventa:invoke:integrations:get-whatsapp-bridge-info')
