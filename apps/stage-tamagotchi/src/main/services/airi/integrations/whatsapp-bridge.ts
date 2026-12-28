import type { Buffer } from 'node:buffer'
import type { ChildProcess } from 'node:child_process'

import type { IntegrationsWhatsAppBridgeInfo, IntegrationWebhookRegistration } from '@proj-airi/stage-ui/libs/integrations/types'

import process, { env } from 'node:process'

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { useLogg } from '@guiiai/logg'

const log = useLogg('main/whatsapp-bridge').useGlobalConfig()

export interface WhatsAppBridgeSupervisor {
  start: () => Promise<void>
  stop: () => Promise<void>
  updateTargets: (registrations: IntegrationWebhookRegistration[], webhookBaseUrl: string) => void
  info: () => IntegrationsWhatsAppBridgeInfo
}

function defaultDataRoot() {
  const dataHome = env.XDG_DATA_HOME?.trim() || join(homedir(), '.local', 'share')
  return join(dataHome, 'airi-local', 'whatsapp-bridge')
}

function buildTargets(registrations: IntegrationWebhookRegistration[], webhookBaseUrl: string) {
  const base = webhookBaseUrl.replace(/\/+$/, '')
  return registrations
    .filter(item => item.enabled && item.kind === 'whatsapp' && item.token)
    .map(item => `${base}/api/integrations/${encodeURIComponent(item.id)}/webhook?token=${encodeURIComponent(item.token)}`)
}

/**
 * Starts and supervises the optional Go/whatsmeow WhatsApp bridge that ships beside local AIRI data.
 * The bridge receives the enabled WhatsApp integration webhook URLs and forwards normalized messages to them.
 */
export function createWhatsAppBridgeSupervisor(): WhatsAppBridgeSupervisor {
  const runtimeRoot = env.AIRI_WHATSAPP_BRIDGE_RUNTIME_DIR?.trim() || defaultDataRoot()
  const binaryPath = env.AIRI_WHATSAPP_BRIDGE_BIN?.trim() || join(runtimeRoot, 'whatsapp-bridge')
  const dataDir = env.AIRI_WHATSAPP_BRIDGE_DATA_DIR?.trim() || join(runtimeRoot, 'data')
  const port = Number(env.AIRI_WHATSAPP_BRIDGE_PORT) || 8790
  const baseUrl = `http://127.0.0.1:${port}`

  let child: ChildProcess | undefined
  let stopping = false
  let targets: string[] = []
  let targetRevision = 0
  let restartTimer: ReturnType<typeof setTimeout> | undefined
  let syncInFlight: Promise<void> | undefined
  let available = existsSync(binaryPath)

  function healthUrl() {
    return `${baseUrl}/health`
  }

  async function isBridgeAlive(timeoutMs = 1200) {
    try {
      const response = await fetch(healthUrl(), { signal: AbortSignal.timeout(timeoutMs) })
      if (!response.ok)
        return false
      const body = await response.json().catch(() => undefined) as { service?: unknown } | undefined
      return body?.service === 'airi-whatsapp-bridge'
    }
    catch {
      return false
    }
  }

  async function postTargets() {
    if (!targets.length && !await isBridgeAlive(700))
      return
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        const response = await fetch(`${baseUrl}/config`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ webhooks: targets }),
          signal: AbortSignal.timeout(1500),
        })
        if (response.ok) {
          available = true
          return
        }
      }
      catch {}
      if (stopping)
        return
      await new Promise(resolve => setTimeout(resolve, 350))
    }
    log.warn('Não foi possível enviar a configuração de webhooks para a ponte do WhatsApp')
  }

  async function syncTargets() {
    const revision = targetRevision
    if (syncInFlight)
      return await syncInFlight
    syncInFlight = (async () => {
      await postTargets()
      if (revision !== targetRevision && !stopping)
        await syncTargets()
    })().finally(() => {
      syncInFlight = undefined
    })
    return await syncInFlight
  }

  function scheduleRestart() {
    if (stopping || restartTimer)
      return
    restartTimer = setTimeout(() => {
      restartTimer = undefined
      if (!stopping)
        void startBridge().catch(error => log.withError(error).warn('Falha ao reiniciar a ponte do WhatsApp'))
    }, 3000)
    restartTimer.unref?.()
  }

  async function startBridge() {
    if (stopping)
      return
    if (await isBridgeAlive()) {
      available = true
      log.log('Ponte do WhatsApp já está ativa; reutilizando')
      void syncTargets()
      return
    }
    if (!existsSync(binaryPath)) {
      available = false
      log.warn(`Ponte Go do WhatsApp não encontrada em ${binaryPath}; compile services/whatsapp-bridge para ativá-la`)
      return
    }
    try {
      mkdirSync(dataDir, { recursive: true, mode: 0o700 })
    }
    catch (error) {
      log.withError(error).warn('Falha ao criar diretório de dados da ponte do WhatsApp')
    }

    available = true
    const spawned = spawn(binaryPath, [], {
      env: {
        ...process.env,
        WHATSAPP_BRIDGE_ADDR: `127.0.0.1:${port}`,
        WHATSAPP_BRIDGE_DATA_DIR: dataDir,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child = spawned
    const logLine = (chunk: Buffer) => {
      const text = chunk.toString('utf-8').trim()
      if (text)
        log.log(text)
    }
    spawned.stdout?.on('data', logLine)
    spawned.stderr?.on('data', logLine)
    spawned.on('error', (error) => {
      available = false
      log.withError(error).warn(`Falha ao iniciar a ponte do WhatsApp (${binaryPath})`)
    })
    spawned.on('exit', (code, signal) => {
      if (child === spawned)
        child = undefined
      available = false
      if (!stopping)
        log.withFields({ code, signal }).warn('Ponte do WhatsApp encerrou; tentando reiniciar')
      scheduleRestart()
    })

    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (await isBridgeAlive(600)) {
        available = true
        void syncTargets()
        return
      }
      if (stopping || child !== spawned)
        return
      await new Promise(resolve => setTimeout(resolve, 250))
    }
    log.warn('Ponte do WhatsApp não respondeu ao health check inicial')
  }

  return {
    async start() {
      stopping = false
      await startBridge()
    },
    async stop() {
      stopping = true
      if (restartTimer) {
        clearTimeout(restartTimer)
        restartTimer = undefined
      }
      const active = child
      child = undefined
      if (!active)
        return
      await new Promise<void>((resolve) => {
        const finish = () => resolve()
        active.once('exit', finish)
        active.kill('SIGTERM')
        setTimeout(() => {
          if (!active.killed)
            active.kill('SIGKILL')
          resolve()
        }, 2000).unref?.()
      })
      available = existsSync(binaryPath)
    },
    updateTargets(registrations, webhookBaseUrl) {
      targets = buildTargets(registrations, webhookBaseUrl)
      targetRevision += 1
      if (stopping)
        return
      void syncTargets().catch(error => log.withError(error).warn('Falha ao sincronizar destinos da ponte do WhatsApp'))
    },
    info() {
      return { url: baseUrl, available }
    },
  }
}
