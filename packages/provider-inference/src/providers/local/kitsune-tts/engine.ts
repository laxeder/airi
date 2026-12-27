import type { VoiceInfo } from '../../../types'

export const DEFAULT_KITSUNE_TTS_BASE_URL = 'http://127.0.0.1:8765/'

export interface KitsuneVoice {
  description?: string
  gender?: string
  id: string
  language?: string
  languages?: Array<{ code: string, title?: string }>
  model?: string
  name?: string
}

export interface KitsuneHealth {
  backend?: string
  device?: string
  engine?: string
  model?: string
  sample_rate?: number
  speakers?: string[]
  status?: string
  voices?: KitsuneVoice[]
}

export interface KitsuneSpeechOptions {
  input: string
  model?: string
  noiseScale?: number
  signal?: AbortSignal
  speed?: number
  voice: string
}

export interface KitsuneRequestOptions {
  fetch?: typeof globalThis.fetch
  signal?: AbortSignal
}

export function normalizeKitsuneBaseUrl(baseUrl: string | undefined): string {
  const value = baseUrl?.trim() || DEFAULT_KITSUNE_TTS_BASE_URL
  return value.endsWith('/') ? value : `${value}/`
}

function buildUrl(baseUrl: string | undefined, path: string): URL {
  try {
    return new URL(path, normalizeKitsuneBaseUrl(baseUrl))
  }
  catch {
    throw new Error('The Base URL is not an absolute http:// or https:// address.')
  }
}

async function request(
  baseUrl: string | undefined,
  endpoint: string,
  init: RequestInit,
  options?: KitsuneRequestOptions,
): Promise<Response> {
  const doFetch = options?.fetch ?? globalThis.fetch
  const response = await doFetch(buildUrl(baseUrl, endpoint), {
    redirect: 'error',
    signal: options?.signal,
    ...init,
  })

  if (!response.ok) {
    const detail = (await response.text()).trim()
    const suffix = detail ? `: ${detail.slice(0, 200)}` : ''
    throw new Error(`Kitsune-TTS engine answered ${response.status} ${response.statusText} for /${endpoint}${suffix}`)
  }

  return response
}

export async function fetchKitsuneHealth(
  baseUrl: string | undefined,
  options?: KitsuneRequestOptions,
): Promise<KitsuneHealth> {
  const response = await request(baseUrl, 'health', { method: 'GET' }, options)
  return await response.json() as KitsuneHealth
}

export async function fetchKitsuneVoices(
  baseUrl: string | undefined,
  options?: KitsuneRequestOptions,
): Promise<KitsuneVoice[]> {
  const response = await request(baseUrl, 'voices', { method: 'GET' }, options)
  const payload = await response.json() as { voices?: KitsuneVoice[] } | KitsuneVoice[]
  if (Array.isArray(payload))
    return payload
  return Array.isArray(payload.voices) ? payload.voices : []
}

export async function synthesizeKitsuneSpeech(
  baseUrl: string | undefined,
  options: KitsuneSpeechOptions,
  requestOptions?: KitsuneRequestOptions,
): Promise<ArrayBuffer> {
  const body = {
    input: options.input,
    model: options.model ?? 'nyra-250k',
    noise_scale: options.noiseScale ?? 0.667,
    response_format: 'wav',
    speed: options.speed ?? 1,
    voice: options.voice,
  }
  const response = await request(
    baseUrl,
    'v1/audio/speech',
    {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
      signal: options.signal,
    },
    requestOptions,
  )
  return await response.arrayBuffer()
}

export function toKitsuneVoiceInfo(voice: KitsuneVoice, providerId: string): VoiceInfo {
  const languages = voice.languages?.length
    ? voice.languages.map(language => ({ code: language.code, title: language.title ?? language.code }))
    : [{ code: voice.language ?? 'pt-BR', title: voice.language === 'pt-BR' || !voice.language ? 'Português (Brasil)' : voice.language }]

  return {
    id: voice.id,
    name: voice.name ?? voice.id,
    provider: providerId,
    description: voice.description,
    gender: voice.gender,
    compatibleModels: voice.model ? [voice.model] : undefined,
    languages,
  }
}
