import JSZip from 'jszip'

import { describe, expect, it, vi } from 'vitest'

import { displayModelCatalog, downloadCatalogModel, formatByteSize, mapUviAvatarsManifest, UVI_AVATARS_BASE_URL } from './display-model-catalog'

const gltfBytes = new Uint8Array([0x67, 0x6C, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00])

describe('display model catalog', () => {
  it('lists metadata only with valid public sources for VRM and Live2D', () => {
    const ids = new Set<string>()
    const fileNames = new Set<string>()

    for (const entry of displayModelCatalog) {
      expect(entry.id).not.toBe('')
      expect(ids.has(entry.id)).toBe(false)
      ids.add(entry.id)

      expect(['vrm', 'live2d-zip']).toContain(entry.format)
      expect(entry.fileName.toLowerCase().endsWith(entry.format === 'vrm' ? '.vrm' : '.zip')).toBe(true)
      expect(fileNames.has(entry.fileName.toLowerCase())).toBe(false)
      fileNames.add(entry.fileName.toLowerCase())

      if (entry.format === 'vrm') {
        expect(entry.downloadUrl).toMatch(/^https:\/\//)
        expect(entry.downloadUrl).not.toMatch(/^data:/)
      }
      else {
        expect(entry.files?.baseUrl).toMatch(/^https:\/\//)
        expect(entry.files?.paths.length).toBeGreaterThan(0)
        expect(entry.files?.paths.some(path => path.endsWith('.model3.json'))).toBe(true)
      }
      expect(entry.sourceUrl).toMatch(/^https:\/\//)
      if (entry.previewUrl)
        expect(entry.previewUrl).toMatch(/^https:\/\//)
      if (entry.sizeBytes !== undefined)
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

  it('builds a Live2D ZIP from a folder source', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('.model3.json'))
        return new Response('{"Version":3}', { status: 200 })
      return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 })
    })
    const progress: Array<[number, number]> = []
    const entry = {
      ...displayModelCatalog[0],
      id: 'live2d-test',
      format: 'live2d-zip' as const,
      downloadUrl: undefined,
      files: {
        baseUrl: 'https://example.test/model/',
        paths: ['Model.model3.json', 'textures/tex.png'],
      },
      fileName: 'Model.zip',
      sizeBytes: 100,
    }

    const file = await downloadCatalogModel(entry, {
      fetchImpl,
      onProgress: (received, total) => progress.push([received, total]),
    })

    expect(file.name).toBe('Model.zip')
    expect(file.type).toBe('application/zip')
    expect(progress.at(-1)?.[0]).toBeGreaterThan(0)
    const zip = await JSZip.loadAsync(await file.arrayBuffer())
    expect(Object.keys(zip.files).filter(key => !zip.files[key].dir)).toEqual(['Model.model3.json', 'textures/tex.png'])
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

    await expect(downloadCatalogModel({
      ...entry,
      id: 'live2d-bad',
      format: 'live2d-zip',
      downloadUrl: 'https://example.test/not-a-zip.zip',
      fileName: 'not-a-zip.zip',
    }, {
      fetchImpl: async () => new Response('not a zip', { status: 200 }),
    })).rejects.toThrow('não é um ZIP Live2D válido')
  })

  it('passes the abort signal to fetch', async () => {
    const controller = new AbortController()
    const fetchImpl = vi.fn(async () => new Response(gltfBytes))
    await downloadCatalogModel(displayModelCatalog[0], { fetchImpl, signal: controller.signal })
    expect(fetchImpl).toHaveBeenCalledWith(displayModelCatalog[0].downloadUrl, { signal: controller.signal })
  })

  it('maps the remote uvi-avatars manifest and skips invalid entries', () => {
    const entries = mapUviAvatarsManifest({
      schemaVersion: 2,
      avatars: [
        {
          id: 'abc',
          name: 'Aria',
          vrm: 'avatars/abc/model.vrm',
          thumbnail: 'avatars/abc/preview.png',
          source: 'https://hub.vroid.com/characters/1',
          license: { author: 'Autora' },
        },
        { id: 'missing-vrm', name: 'Sem VRM' },
        null,
      ],
    })

    expect(entries).toEqual([{
      id: 'uvi-abc',
      name: 'Aria',
      description: 'Avatar VRM público do catálogo uvi-avatars (VRoid).',
      author: 'Autora',
      sourceUrl: 'https://hub.vroid.com/characters/1',
      category: 'vroid',
      format: 'vrm',
      downloadUrl: `${UVI_AVATARS_BASE_URL}avatars/abc/model.vrm`,
      fileName: 'Aria.vrm',
      previewUrl: `${UVI_AVATARS_BASE_URL}avatars/abc/preview.png`,
      tags: ['anime', 'vroid', 'vrm'],
    }])
  })

  it('formats byte sizes', () => {
    expect(formatByteSize(238284)).toBe('233 KB')
    expect(formatByteSize(7936960)).toBe('7.6 MB')
    expect(formatByteSize(0)).toBe('0 MB')
  })
})
