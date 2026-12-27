import { createPinia, disposePinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { displayModelCatalog } from '../libs/display-model-catalog'
import { useDisplayModelCatalogStore } from './display-model-catalog'
import { DisplayModelFormat, useDisplayModelsStore } from './display-models'

const gltfBytes = new Uint8Array([0x67, 0x6C, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00])

describe('display model catalog store', () => {
  let activePinia: ReturnType<typeof createPinia> | undefined
  let addDisplayModel: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    activePinia = createPinia()
    setActivePinia(activePinia)
    vi.clearAllMocks()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(gltfBytes)))
    const displayModelsStore = useDisplayModelsStore()
    displayModelsStore.displayModels = []
    addDisplayModel = vi.spyOn(displayModelsStore, 'addDisplayModel').mockImplementation(async (format, file, metadata) => {
      const model = { id: 'display-model-new', format, type: 'file' as const, file, name: file.name, importedAt: 1, ...metadata }
      displayModelsStore.displayModels.unshift(model)
      return model
    })
  })

  afterEach(() => {
    if (activePinia) {
      disposePinia(activePinia)
      activePinia = undefined
    }
    vi.unstubAllGlobals()
  })

  it('downloads and adds a catalog model with its metadata', async () => {
    const store = useDisplayModelCatalogStore()
    const entry = displayModelCatalog[0]

    const installed = await store.install(entry)

    expect(installed).toMatchObject({ catalogId: entry.id })
    expect(addDisplayModel).toHaveBeenCalledWith(DisplayModelFormat.VRM, expect.objectContaining({ name: entry.fileName }), {
      catalogId: entry.id,
      sourceUrl: entry.sourceUrl,
    })
    expect(store.isInstalled(entry.id)).toBe(true)
    expect(store.installingIds).toEqual([])
  })

  it('records an error and lets the user retry', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('offline', { status: 503 }))
    const store = useDisplayModelCatalogStore()
    const entry = displayModelCatalog[0]

    const installed = await store.install(entry)

    expect(installed).toBeUndefined()
    expect(addDisplayModel).not.toHaveBeenCalled()
    expect(store.errors[entry.id]).toBe('HTTP 503')
    expect(store.isInstalled(entry.id)).toBe(false)

    store.clearError(entry.id)
    expect(store.errors[entry.id]).toBeUndefined()
  })

  it('does not download again while installing or after installation', async () => {
    let resolveFetch!: (response: Response) => void
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve
    }))
    const store = useDisplayModelCatalogStore()
    const entry = displayModelCatalog[0]

    const first = store.install(entry)
    const second = store.install(entry)
    expect(store.isInstalling(entry.id)).toBe(true)

    resolveFetch(new Response(gltfBytes))
    await first
    await second

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(addDisplayModel).toHaveBeenCalledTimes(1)
  })
})
