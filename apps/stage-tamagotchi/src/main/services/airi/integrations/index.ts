import type { IntegrationWebhookRegistration } from '@proj-airi/stage-ui/libs/integrations/types'
import type { H3Event } from 'h3'
import type { LifecycleContext } from 'injeca'

import type { IntegrationWebhookReceivedPayload } from '../../../../shared/eventa/integrations'

import { Buffer } from 'node:buffer'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { env } from 'node:process'

import { useLogg } from '@guiiai/logg'
import { defineInvokeHandler } from '@moeru/eventa'
import { createContext } from '@moeru/eventa/adapters/electron/main'
import { errorMessageFrom } from '@moeru/std'
import { BrowserWindow, ipcMain } from 'electron'
import { getQuery, getRequestURL, H3, readRawBody, setResponseHeader, setResponseStatus } from 'h3'

import {
  integrationsFetchResource,
  integrationsGetServerInfo,
  integrationsGetWhatsAppBridgeInfo,
  integrationsNotify,
  integrationsPostWebhook,
  integrationsSetWebhooks,
  integrationWebhookReceived,
} from '../../../../shared/eventa/integrations'
import { showNotification } from '../../../libs/electron/notification'
import { createWindowBroadcast } from '../../../libs/electron/window-broadcast'
import { createH3Server } from '../http-server/server'
import { createWhatsAppBridgeSupervisor } from './whatsapp-bridge'

const log = useLogg('main/integrations').useGlobalConfig()

const DEFAULT_HOST = '127.0.0.1'
const DEFAULT_PORT = 8788
const MAX_BODY_BYTES = 15 * 1024 * 1024
const MAX_RESOURCE_BYTES = 25 * 1024 * 1024
const OUTBOUND_TIMEOUT_MS = 15_000
const RESOURCE_TIMEOUT_MS = 30_000

function configuredHost() {
  return env.AIRI_INTEGRATIONS_HOST?.trim() || DEFAULT_HOST
}

function configuredPort() {
  const parsed = Number(env.AIRI_INTEGRATIONS_PORT)
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : DEFAULT_PORT
}

function jsonResponse(event: H3Event, status: number, body: unknown) {
  setResponseStatus(event, status)
  setResponseHeader(event, 'content-type', 'application/json; charset=utf-8')
  setResponseHeader(event, 'cache-control', 'no-store')
  return JSON.stringify(body)
}

export function normalizeToken(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export function tokensMatch(expected: string, provided: string) {
  if (!expected || !provided)
    return false
  const expectedBytes = Buffer.from(expected)
  const providedBytes = Buffer.from(provided)
  if (expectedBytes.length !== providedBytes.length)
    return false
  return timingSafeEqual(expectedBytes, providedBytes)
}

function requestToken(event: H3Event) {
  const query = getQuery(event) as Record<string, unknown>
  const queryToken = normalizeToken(query.token)
  if (queryToken)
    return queryToken
  const header = normalizeToken(event.headers.get('x-airi-token'))
  if (header)
    return header
  const authorization = normalizeToken(event.headers.get('authorization'))
  if (authorization.toLowerCase().startsWith('bearer '))
    return authorization.slice(7).trim()
  return ''
}

function extractIntegrationPath(pathname: string) {
  const match = pathname.match(/^\/api\/integrations\/([^/]+)\/webhook\/?$/)
  if (!match)
    return undefined
  try {
    return decodeURIComponent(match[1])
  }
  catch {
    return undefined
  }
}

function parseBody(raw: string | Buffer | undefined): unknown {
  if (raw === undefined || raw === null)
    return {}
  const text = typeof raw === 'string' ? raw : raw.toString('utf-8')
  if (!text.trim())
    return {}
  if (Buffer.byteLength(text, 'utf-8') > MAX_BODY_BYTES)
    throw new Error('O corpo do webhook é maior que o limite de 15 MB.')
  try {
    return JSON.parse(text)
  }
  catch {
    return { text }
  }
}

function validHttpUrl(value: string) {
  let parsed: URL
  try {
    parsed = new URL(value)
  }
  catch {
    throw new Error('URL inválida.')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    throw new Error('A URL precisa começar com http:// ou https://.')
  return parsed
}

/**
 * Owns the loopback HTTP endpoint that external services and bridges call with webhook payloads.
 * The renderer sends the active integration ids and tokens; the main process only validates and forwards events.
 */
export function setupIntegrations(params: { on: LifecycleContext['on'] }) {
  const host = configuredHost()
  const port = configuredPort()
  const registrations = new Map<string, IntegrationWebhookRegistration>()
  const serverInfo = { host, port, baseUrl: `http://${host}:${port}` }
  const broadcast = createWindowBroadcast(error => log.withError(error).warn('Failed to broadcast integration webhook'))
  const whatsappBridge = createWhatsAppBridgeSupervisor()
  const { context } = createContext(ipcMain)

  const app = new H3()
  app.use('/health', event => jsonResponse(event, 200, { ok: true, service: 'airi-integrations', host, port }))
  app.use('/api/integrations/**', async (event) => {
    const method = event.method || 'GET'
    if (method === 'OPTIONS') {
      setResponseStatus(event, 204)
      return ''
    }
    if (method !== 'POST')
      return jsonResponse(event, 405, { ok: false, error: 'Método não permitido. Use POST.' })

    const integrationId = extractIntegrationPath(getRequestURL(event).pathname)
    if (!integrationId)
      return jsonResponse(event, 404, { ok: false, error: 'Rota de integração não encontrada.' })

    const registration = registrations.get(integrationId)
    if (!registration)
      return jsonResponse(event, 404, { ok: false, error: 'Integração não encontrada ou ainda não carregada.' })
    if (!registration.enabled)
      return jsonResponse(event, 403, { ok: false, error: 'Integração desativada.' })
    if (!tokensMatch(registration.token, requestToken(event)))
      return jsonResponse(event, 401, { ok: false, error: 'Token inválido.' })

    let payload: unknown
    try {
      payload = parseBody(await readRawBody(event))
    }
    catch (error) {
      return jsonResponse(event, 413, { ok: false, error: errorMessageFrom(error) ?? 'Corpo inválido.' })
    }

    const eventId = randomUUID()
    const receivedAt = new Date().toISOString()
    const envelope: IntegrationWebhookReceivedPayload = { integrationId, eventId, receivedAt, payload }
    broadcast(BrowserWindow.getAllWindows(), integrationWebhookReceived, envelope)
    log.withFields({ integrationId, eventId }).log('Webhook de integração recebido')
    return jsonResponse(event, 202, { ok: true, accepted: true, integrationId, eventId, receivedAt })
  })

  const server = createH3Server({ app, host, port })

  params.on('start', async () => {
    try {
      const address = await server.start()
      log.withFields({ baseUrl: address.baseUrl }).log('Servidor de integrações iniciado')
    }
    catch (error) {
      log.withError(error).error(`Falha ao iniciar o servidor de integrações em ${serverInfo.baseUrl}`)
    }
    void whatsappBridge.start().catch(error => log.withError(error).warn('Falha ao iniciar a ponte do WhatsApp'))
  })
  params.on('stop', async () => {
    try {
      await whatsappBridge.stop()
    }
    catch (error) {
      log.withError(error).warn('Falha ao parar a ponte do WhatsApp')
    }
    try {
      await server.stop()
    }
    catch (error) {
      log.withError(error).warn('Falha ao parar o servidor de integrações')
    }
  })

  defineInvokeHandler(context, integrationsGetServerInfo, () => serverInfo)
  defineInvokeHandler(context, integrationsGetWhatsAppBridgeInfo, () => whatsappBridge.info())
  defineInvokeHandler(context, integrationsSetWebhooks, (items) => {
    registrations.clear()
    for (const item of Array.isArray(items) ? items : []) {
      if (!item || typeof item.id !== 'string' || typeof item.token !== 'string')
        continue
      registrations.set(item.id, {
        id: item.id,
        token: item.token,
        enabled: item.enabled === true,
        ...(item.kind === 'whatsapp' || item.kind === 'webhook' ? { kind: item.kind } : {}),
      })
    }
    whatsappBridge.updateTargets(Array.from(registrations.values()), serverInfo.baseUrl)
    return serverInfo
  })
  defineInvokeHandler(context, integrationsNotify, (payload) => {
    const title = typeof payload?.title === 'string' && payload.title.trim() ? payload.title.trim().slice(0, 120) : 'AIRI'
    const body = typeof payload?.body === 'string' ? payload.body.trim().slice(0, 1200) : ''
    if (!body)
      return
    showNotification({ title, body })
  })
  defineInvokeHandler(context, integrationsPostWebhook, async (payload) => {
    const target = validHttpUrl(String(payload?.url ?? '').trim())
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    if (typeof payload?.token === 'string' && payload.token.trim())
      headers.authorization = `Bearer ${payload.token.trim()}`
    try {
      const response = await fetch(target, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload?.payload ?? null),
        signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
      })
      const text = await response.text().catch(() => '')
      return {
        ok: response.ok,
        status: response.status,
        ...(response.ok ? {} : { error: text.trim().slice(0, 500) || `HTTP ${response.status}` }),
      }
    }
    catch (error) {
      return { ok: false, error: errorMessageFrom(error) ?? 'Falha de rede ao enviar o webhook' }
    }
  })
  defineInvokeHandler(context, integrationsFetchResource, async (payload) => {
    const target = validHttpUrl(String(payload?.url ?? '').trim())
    try {
      const response = await fetch(target, { signal: AbortSignal.timeout(RESOURCE_TIMEOUT_MS) })
      if (!response.ok)
        throw new Error(`HTTP ${response.status} ao baixar o recurso`)
      const contentLength = Number(response.headers.get('content-length') || '0')
      if (contentLength > MAX_RESOURCE_BYTES)
        throw new Error('O recurso excede o limite de 25 MB.')
      const buffer = Buffer.from(await response.arrayBuffer())
      if (buffer.byteLength > MAX_RESOURCE_BYTES)
        throw new Error('O recurso excede o limite de 25 MB.')
      return {
        contentType: response.headers.get('content-type') || undefined,
        base64: buffer.toString('base64'),
      }
    }
    catch (error) {
      throw new Error(errorMessageFrom(error) ?? 'Falha ao baixar o recurso da mensagem.')
    }
  })

  return {
    start: server.start,
    stop: server.stop,
    serverInfo,
  }
}
