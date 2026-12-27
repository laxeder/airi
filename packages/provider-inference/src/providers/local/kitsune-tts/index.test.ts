import type { ProviderTranslator, SpeechProvider } from '../../../types'

import { generateSpeech } from '@xsai/audio'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { providerKitsuneTts } from '.'
import { getProviderValidationIntervalMs } from '../../../validators/run'

const translate: ProviderTranslator = key => key

interface EngineCall {
  init: RequestInit
  url: URL
}

function installEngine(): EngineCall[] {
  const calls: EngineCall[] = []
  vi.stubGlobal('fetch', async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = new URL(String(input))
    calls.push({ init: init ?? {}, url })

    switch (url.pathname) {
      case '/health':
        return Response.json({ engine: 'kitsune-tts', speakers: ['nyra'], status: 'ok' })
      case '/voices':
        return Response.json({
          voices: [{
            description: 'Voz Nyra — Kitsune-TTS (pt-BR)',
            gender: 'female',
            id: 'nyra',
            languages: [{ code: 'pt-BR', title: 'Português (Brasil)' }],
            model: 'nyra-250k',
            name: 'Nyra',
          }, {
            gender: 'female',
            id: 'frieren',
            languages: [{ code: 'pt-BR', title: 'Português (Brasil)' }],
            model: 'kitsune-v1',
            name: 'Frieren',
          }],
        })
      case '/v1/audio/speech':
        return new Response(new Uint8Array([82, 73, 70, 70]), {
          headers: { 'Content-Type': 'audio/wav' },
        })
      default:
        throw new Error(`unexpected endpoint ${url.pathname}`)
    }
  })
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('kitsune tts provider definition', () => {
  it('ships the documented local server default and voice controls', async () => {
    const config = z.parse(await providerKitsuneTts.createProviderConfig({ t: translate }), {})
    expect(config.baseUrl).toBe('http://127.0.0.1:8765/')
    expect(config.voiceSettings).toEqual({ noiseScale: 0.667, speed: 1 })
  })

  it('declares the reachability schedule where the interval reader looks for it', async () => {
    const intervalMs = await getProviderValidationIntervalMs({
      contextOptions: { t: translate },
      definition: providerKitsuneTts,
    })

    expect(intervalMs).toBe(15_000)
  })

  it('validates the base url before probing the engine', async () => {
    const validator = await providerKitsuneTts.validators?.validateConfig?.[0]({ t: translate })
    expect((await validator?.validator({ baseUrl: '' }, { t: translate }))?.valid).toBe(false)
    expect((await validator?.validator({ baseUrl: 'not-a-url' }, { t: translate }))?.valid).toBe(false)
    expect((await validator?.validator({ baseUrl: 'http://127.0.0.1:8765/' }, { t: translate }))?.valid).toBe(true)
  })

  it('passes reachability when the engine answers its health endpoint', async () => {
    const calls = installEngine()
    const validator = await providerKitsuneTts.validators?.validateProvider?.[0]({ t: translate })
    const config = { baseUrl: 'http://127.0.0.1:8765/' }

    const result = await validator?.validator(
      config,
      await providerKitsuneTts.createProvider(config),
      {},
      { t: translate },
    )

    expect(result?.valid).toBe(true)
    expect(calls[0].url.pathname).toBe('/health')
  })

  it('tells the user to check the port when the engine is down', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('Failed to fetch')
    })
    const validator = await providerKitsuneTts.validators?.validateProvider?.[0]({ t: translate })
    const config = { baseUrl: 'http://127.0.0.1:8765/' }

    const result = await validator?.validator(
      config,
      await providerKitsuneTts.createProvider(config),
      {},
      { t: translate },
    )

    expect(result?.valid).toBe(false)
    expect(result?.reason).toContain('Base URL matches its port')
  })

  it('lists the Nyra and Kitsune V1 models', async () => {
    const models = await providerKitsuneTts.extraMethods?.listModels?.(
      { baseUrl: 'http://127.0.0.1:8765/' },
      await providerKitsuneTts.createProvider({ baseUrl: 'http://127.0.0.1:8765/' }),
    )
    expect(models?.map(model => model.id)).toEqual(['nyra-250k', 'kitsune-v1'])
  })

  it('loads the voices from the local engine', async () => {
    installEngine()
    const config = { baseUrl: 'http://127.0.0.1:8765/' }
    const voices = await providerKitsuneTts.extraMethods?.listVoices?.(
      config,
      await providerKitsuneTts.createProvider(config),
    )

    expect(voices).toEqual([{
      compatibleModels: ['nyra-250k'],
      description: 'Voz Nyra — Kitsune-TTS (pt-BR)',
      gender: 'female',
      id: 'nyra',
      languages: [{ code: 'pt-BR', title: 'Português (Brasil)' }],
      name: 'Nyra',
      provider: 'kitsune-tts',
    }, {
      compatibleModels: ['kitsune-v1'],
      description: undefined,
      gender: 'female',
      id: 'frieren',
      languages: [{ code: 'pt-BR', title: 'Português (Brasil)' }],
      name: 'Frieren',
      provider: 'kitsune-tts',
    }])
  })
})

describe('kitsune tts speech provider', () => {
  it('synthesizes speech through the OpenAI-compatible speech endpoint', async () => {
    const calls = installEngine()
    const provider = await providerKitsuneTts.createProvider({
      baseUrl: 'http://127.0.0.1:8765',
      voiceSettings: { noiseScale: 0.8, speed: 1.25 },
    }) as SpeechProvider

    const audio = await generateSpeech(provider.speech('kitsune-v1'), {
      input: 'Oi! Eu sou a Frieren.',
      voice: 'frieren',
    })

    expect(calls[0].url.pathname).toBe('/v1/audio/speech')
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({
      input: 'Oi! Eu sou a Frieren.',
      model: 'kitsune-v1',
      noise_scale: 0.8,
      response_format: 'wav',
      speed: 1.25,
      voice: 'frieren',
    })
    expect(Array.from(new Uint8Array(await audio.arrayBuffer()))).toEqual([82, 73, 70, 70])
  })

  it('refuses to synthesize without a selected voice', async () => {
    installEngine()
    const provider = await providerKitsuneTts.createProvider({ baseUrl: 'http://127.0.0.1:8765/' }) as SpeechProvider

    await expect(generateSpeech(provider.speech('nyra-250k'), { input: 'Oi', voice: '' }))
      .rejects
      .toThrow(/No voice selected/)
  })
})
