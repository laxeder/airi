import { describe, expect, it, vi } from 'vitest'

import { displayModelCatalog, downloadCatalogModel, formatByteSize } from './display-model-catalog'

const gltfBytes = new Uint8Array([0x67, 0x6C, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00])

describe('display model catalog', () => {
  it('lists metadata only with valid HTTPS VRM sources', () => {
    const ids = new Set<string>()
    const fileNames = new Set<string>()

    for (const entry of displayModelCatalog) {
      expect(entry.id).not.toBe('')
      expect(ids.has(entry.id)).toBe(false)
      ids.add(entry.id)

      expect(entry.fileName.toLowerCase().endsWith('.vrm')).toBe(true)
      expect(fileNames.has(entry.fileName.toLowerCase())).toBe(false)
      fileNames.add(entry.fileName.toLowerCase())

      expect(entry.downloadUrl).toMatch(/^https:\/\//)
      expect(entry.downloadUrl).not.toMatch(/^data:/)
      expect(entry.sourceUrl).toMatch(/^https:\/\//)
      if (entry.previewUrl)
        expect(entry.previewUrl).toMatch(/^https:\/\//)
      expect(entry.sizeBytes).toBeGreaterThan(0)
    }
  })

  it('streams a VRM and reports progress', async () => {
    const fetchImpl = vi.fn(async () => new Response(gltfBytes, {
      headers: { 'content-length': String(gltfBytes.byteLength) },
    }))
    const progress: Array<[number, number]> = []
    const entry = displayModelCatalog[0]

    const file = await downloadCatalogModel(entry, {
      fetchImpl,
      onProgress: (received, total) => progress.push([received, total]),
    })

    expect(fetchImpl).toHaveBeenCalledWith(entry.downloadUrl, { signal: undefined })
    expect(file.name).toBe(entry.fileName)
    expect(file.size).toBe(gltfBytes.byteLength)
    expect(progress.at(-1)).toEqual([gltfBytes.byteLength, gltfBytes.byteLength])
  })

  it('rejects HTTP errors and non-VRM responses', async () => {
    const entry = displayModelCatalog[0]

    await expect(downloadCatalogModel(entry, {
      fetchImpl: async () => new Response('not found', { status: 404 }),
    })).rejects.toThrow('HTTP 404')

    await expect(downloadCatalogModel(entry, {
      fetchImpl: async () => new Response('not a model', { status: 200 }),
    })).rejects.toThrow('não é um VRM válido')

    await expect(downloadCatalogModel(entry, {
      fetchImpl: async () => new Response(new Uint8Array(), { status: 200 }),
    })).rejects.toThrow('arquivo vazio')
  })

  it('passes the abort signal to fetch', async () => {
    const controller = new AbortController()
    const fetchImpl = vi.fn(async () => new Response(gltfBytes))
    await downloadCatalogModel(displayModelCatalog[0], { fetchImpl, signal: controller.signal })
    expect(fetchImpl).toHaveBeenCalledWith(displayModelCatalog[0].downloadUrl, { signal: controller.signal })
  })

  it('formats byte sizes', () => {
    expect(formatByteSize(238284)).toBe('233 KB')
    expect(formatByteSize(7936960)).toBe('7.6 MB')
    expect(formatByteSize(0)).toBe('0 MB')
  })
})
