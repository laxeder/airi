import type { SpeechModel } from '@xsai/audio'

import { errorMessageFrom } from '@moeru/std'
import { z } from 'zod'

import { defineProvider } from '../../registry'
import {
  DEFAULT_KITSUNE_TTS_BASE_URL,
  fetchKitsuneHealth,
  fetchKitsuneVoices,
  normalizeKitsuneBaseUrl,
  synthesizeKitsuneSpeech,
  toKitsuneVoiceInfo,
} from './engine'

const REACHABILITY_TIMEOUT_MS = 5_000
const REACHABILITY_INTERVAL_MS = 15_000
const MODEL_IDS = {
  kitsune: 'kitsune-v1',
  nyra: 'nyra-250k',
} as const
const DEFAULT_VOICE_SETTINGS = { noiseScale: 0.667, speed: 1 }

const voiceSettingsSchema = z.object({
  noiseScale: z.number().min(0).max(1.5).default(DEFAULT_VOICE_SETTINGS.noiseScale),
  speed: z.number().min(0.5).max(2).default(DEFAULT_VOICE_SETTINGS.speed),
})

const kitsuneConfigSchema = z.object({
  baseUrl: z.string().default(DEFAULT_KITSUNE_TTS_BASE_URL),
  voiceSettings: voiceSettingsSchema.default(DEFAULT_VOICE_SETTINGS),
})

export type KitsuneTtsConfig = z.input<typeof kitsuneConfigSchema>

function absoluteUrlError(baseUrl: string | undefined): string {
  const value = baseUrl?.trim() ?? ''
  if (!value)
    return `Base URL is required. Default to ${DEFAULT_KITSUNE_TTS_BASE_URL} for Kitsune-TTS.`

  try {
    const url = new URL(value)
    if (!url.host || (url.protocol !== 'http:' && url.protocol !== 'https:'))
      return 'Base URL is not absolute. Try to include a scheme (http:// or https://).'
  }
  catch {
    return 'Base URL is not absolute. Try to include a scheme (http:// or https://).'
  }

  return ''
}

export const providerKitsuneTts = defineProvider<KitsuneTtsConfig, 'kitsune-tts'>({
  id: 'kitsune-tts',
  name: 'Kitsune TTS (Local)',
  nameLocalize: ({ t }) => t('settings.pages.providers.provider.kitsune-tts.title'),
  description: 'Local Kitsune-TTS speech engine with Nyra and the Kitsune V1 voices (pt-BR).',
  descriptionLocalize: ({ t }) => t('settings.pages.providers.provider.kitsune-tts.description'),
  tasks: ['text-to-speech'],
  icon: 'i-lobe-icons:speaker',
  requiresCredentials: false,
  createProviderConfig: () => kitsuneConfigSchema,
  createProvider(config) {
    const baseUrl = normalizeKitsuneBaseUrl(config.baseUrl)
    const voiceSettings = {
      ...DEFAULT_VOICE_SETTINGS,
      ...config.voiceSettings,
    }

    return {
      speech: (model): SpeechModel => async (options) => {
        if (!options.voice)
          throw new Error('No voice selected. Pick a voice in the speech settings.')

        try {
          const wav = await synthesizeKitsuneSpeech(baseUrl, {
            input: options.input ?? '',
            model: model || MODEL_IDS.nyra,
            noiseScale: voiceSettings.noiseScale,
            signal: options.signal,
            speed: voiceSettings.speed,
            voice: options.voice,
          })
          return new Response(wav, {
            headers: { 'Content-Type': 'audio/wav' },
            status: 200,
          })
        }
        catch (error) {
          console.error('Kitsune-TTS generation failed:', error)
          throw error
        }
      },
    }
  },
  validationRequiredWhen: config => Boolean(config.baseUrl?.trim()),
  validators: {
    validateConfig: [
      ({ t }) => ({
        id: 'kitsune-tts:check-config',
        name: t('settings.pages.providers.catalog.edit.validators.openai-compatible.check-config.title'),
        validator: async (config) => {
          const reason = absoluteUrlError(config.baseUrl)
          if (reason)
            return { errors: [{ error: new Error(reason) }], reason, reasonKey: '', valid: false }

          return { errors: [], reason: '', reasonKey: '', valid: true }
        },
      }),
    ],
    validateProvider: [
      ({ t }) => ({
        id: 'kitsune-tts:check-reachability',
        name: t('settings.pages.providers.catalog.edit.validators.openai-compatible.check-connectivity.title'),
        schedule: {
          intervalMs: REACHABILITY_INTERVAL_MS,
          mode: 'interval',
        },
        validator: async (config) => {
          const controller = new AbortController()
          const timeout = setTimeout(() => controller.abort(), REACHABILITY_TIMEOUT_MS)
          try {
            await fetchKitsuneHealth(config.baseUrl, { signal: controller.signal })
            return { errors: [], reason: '', reasonKey: '', valid: true }
          }
          catch (error) {
            const reason = `Cannot reach the Kitsune-TTS engine: ${errorMessageFrom(error) ?? 'Unknown error'}\n\nMake sure the engine is running and that the Base URL matches its port.`
            return { errors: [{ error }], reason, reasonKey: '', valid: false }
          }
          finally {
            clearTimeout(timeout)
          }
        },
      }),
    ],
  },
  extraMethods: {
    listModels: async () => [{
      id: MODEL_IDS.nyra,
      name: 'Nyra TTS (Kitsune-TTS)',
      provider: 'kitsune-tts',
      description: 'Voz Nyra — Kitsune-TTS VITS2-Slim, pt-BR, 22.05 kHz.',
      contextLength: 0,
      deprecated: false,
    }, {
      id: MODEL_IDS.kitsune,
      name: 'Kitsune TTS V1 (5 vozes)',
      provider: 'kitsune-tts',
      description: 'Vozes Emilia, Frieren, Zero Two, Violet e Hiro — pt-BR, 22.05 kHz.',
      contextLength: 0,
      deprecated: false,
    }],
    voiceCatalogConfig: ({ baseUrl }) => ({ baseUrl }),
    listVoices: async (config, _provider, _model, signal) => {
      const voices = await fetchKitsuneVoices(config.baseUrl, { signal })
      return voices.map(voice => toKitsuneVoiceInfo(voice, 'kitsune-tts'))
    },
  },
})
