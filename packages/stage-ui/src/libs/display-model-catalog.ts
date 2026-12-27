export type CatalogModelCategory = 'anime' | 'vroid' | 'fantasy' | 'other'

export interface CatalogDisplayModel {
  id: string
  name: string
  description: string
  author: string
  sourceUrl: string
  category: CatalogModelCategory
  downloadUrl: string
  fileName: string
  previewUrl?: string
  sizeBytes: number
  tags: string[]
}

export interface DownloadCatalogModelOptions {
  fetchImpl?: typeof fetch
  signal?: AbortSignal
  onProgress?: (receivedBytes: number, totalBytes: number) => void
}

/**
 * Curated VRM models hosted by their original public sources.
 *
 * The repository stores only metadata and direct download URLs; model bytes are
 * fetched and installed on the user's device only after an explicit install click.
 */
export const displayModelCatalog: CatalogDisplayModel[] = [
  {
    id: 'founden-singer',
    name: 'Singer',
    description: 'Cabelo ruivo em maria-chiquinha e vestido de palco creme e verde.',
    author: 'Almighty / founden-bot',
    sourceUrl: 'https://github.com/founden-bot/free-vrm-avatars',
    category: 'anime',
    downloadUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/avatars/singer.vrm',
    fileName: 'Singer.vrm',
    previewUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/images/singer.jpg',
    sizeBytes: 7936960,
    tags: ['anime', 'feminino', 'palco'],
  },
  {
    id: 'founden-mage',
    name: 'Silver Mage',
    description: 'Cabelo prateado, óculos redondos e manto azul-escuro com estrelas.',
    author: 'Almighty / founden-bot',
    sourceUrl: 'https://github.com/founden-bot/free-vrm-avatars',
    category: 'anime',
    downloadUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/avatars/mage.vrm',
    fileName: 'Silver Mage.vrm',
    previewUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/images/mage.jpg',
    sizeBytes: 11494912,
    tags: ['anime', 'masculino', 'fantasia'],
  },
  {
    id: 'founden-fox',
    name: 'Fox-eared Adventurer',
    description: 'Cabelo curto acobreado, orelhas de raposa e jaqueta com capuz verde-azulada.',
    author: 'Almighty / founden-bot',
    sourceUrl: 'https://github.com/founden-bot/free-vrm-avatars',
    category: 'anime',
    downloadUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/avatars/fox.vrm',
    fileName: 'Fox-eared Adventurer.vrm',
    previewUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/images/fox.jpg',
    sizeBytes: 11208260,
    tags: ['anime', 'feminino', 'kemonomimi'],
  },
  {
    id: 'founden-sheep-girl',
    name: 'New Year Sheep Girl',
    description: 'Cabelo creme fofinho, chifres enrolados e roupa de ano novo em vermelho e branco.',
    author: 'Almighty / founden-bot',
    sourceUrl: 'https://github.com/founden-bot/free-vrm-avatars',
    category: 'anime',
    downloadUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/avatars/sheepgirl.vrm',
    fileName: 'New Year Sheep Girl.vrm',
    previewUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/images/sheepgirl.jpg',
    sizeBytes: 7670184,
    tags: ['anime', 'feminino', 'fantasia'],
  },
  {
    id: 'founden-sheep-boy',
    name: 'New Year Sheep Boy',
    description: 'Cabelo preto cacheado, chifres escuros e haori preto com flores de ameixeira.',
    author: 'Almighty / founden-bot',
    sourceUrl: 'https://github.com/founden-bot/free-vrm-avatars',
    category: 'anime',
    downloadUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/avatars/sheepboy.vrm',
    fileName: 'New Year Sheep Boy.vrm',
    previewUrl: 'https://raw.githubusercontent.com/founden-bot/free-vrm-avatars/main/images/sheepboy.jpg',
    sizeBytes: 7662160,
    tags: ['anime', 'masculino', 'fantasia'],
  },
  {
    id: 'deepseek-chan',
    name: 'DeepSeek-chan',
    description: 'Avatar VRM 1.0 em estilo anime com visual de assistente.',
    author: 'tegnike',
    sourceUrl: 'https://github.com/tegnike/deepseek-chan-vrm',
    category: 'anime',
    downloadUrl: 'https://raw.githubusercontent.com/tegnike/deepseek-chan-vrm/main/DeepSeek-chan.vrm',
    fileName: 'DeepSeek-chan.vrm',
    previewUrl: 'https://raw.githubusercontent.com/tegnike/deepseek-chan-vrm/main/docs/images/preview.png',
    sizeBytes: 33616628,
    tags: ['anime', 'feminino', 'vrm1'],
  },
  {
    id: 'madjin-seed-san',
    name: 'Seed-san',
    description: 'Modelo de amostra VRM 1.0 com esqueleto completo.',
    author: 'VRM Consortium / madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'other',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/Seed-san/vrm/Seed-san.vrm',
    fileName: 'Seed-san.vrm',
    previewUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/Seed-san/screenshot/screenshot.png',
    sizeBytes: 10745680,
    tags: ['vrm1', 'amostra'],
  },
  {
    id: 'madjin-orion',
    name: 'Avatar Orion',
    description: 'Avatar de amostra em estilo cartoon/espacial.',
    author: 'madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'other',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/Avatar_Orion.vrm',
    fileName: 'Avatar_Orion.vrm',
    sizeBytes: 6148340,
    tags: ['cartoon', 'amostra'],
  },
  {
    id: 'madjin-cryptovoxels',
    name: 'Cryptovoxels Avatar',
    description: 'Avatar voxel leve para testar o palco rapidamente.',
    author: 'madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'other',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/cryptovoxels.vrm',
    fileName: 'cryptovoxels.vrm',
    sizeBytes: 238284,
    tags: ['voxel', 'leve'],
  },
  {
    id: 'madjin-meebit',
    name: 'Meebit #09842',
    description: 'Avatar colecionável em estilo voxel.',
    author: 'madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'other',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/meebits/meebit_09842.vrm',
    fileName: 'meebit_09842.vrm',
    sizeBytes: 725512,
    tags: ['voxel', 'leve'],
  },
  {
    id: 'vroid-sendagaya-shino',
    name: 'Sendagaya Shino',
    description: 'Avatar VRoid Studio clássico de cabelo longo e roupa escolar.',
    author: 'VRoid / madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'vroid',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/beta/Sendagaya_Shino.vrm',
    fileName: 'Sendagaya_Shino.vrm',
    sizeBytes: 15074328,
    tags: ['vroid', 'anime', 'feminino'],
  },
  {
    id: 'vroid-sendagaya-shibu',
    name: 'Sendagaya Shibu',
    description: 'Avatar VRoid Studio com cabelo curto e roupa urbana.',
    author: 'VRoid / madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'vroid',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/beta/Sendagaya_Shibu.vrm',
    fileName: 'Sendagaya_Shibu.vrm',
    sizeBytes: 17049284,
    tags: ['vroid', 'anime', 'masculino'],
  },
  {
    id: 'vroid-sakurada-fumiriya',
    name: 'Sakurada Fumiriya',
    description: 'Avatar VRoid Studio com visual de ídolo.',
    author: 'VRoid / madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'vroid',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/beta/Sakurada_Fumiriya.vrm',
    fileName: 'Sakurada_Fumiriya.vrm',
    sizeBytes: 19342280,
    tags: ['vroid', 'anime', 'feminino'],
  },
  {
    id: 'vroid-darkness-shibu',
    name: 'Darkness Shibu',
    description: 'Avatar VRoid Studio com estética escura.',
    author: 'VRoid / madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'vroid',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/beta/Darkness_Shibu.vrm',
    fileName: 'Darkness_Shibu.vrm',
    sizeBytes: 20423112,
    tags: ['vroid', 'anime', 'masculino'],
  },
  {
    id: 'vroid-hair-sample-female',
    name: 'VRoid Hair Sample (Female)',
    description: 'Amostra de cabelo feminino do VRoid Studio.',
    author: 'VRoid / madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'vroid',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/beta/HairSample_Female.vrm',
    fileName: 'HairSample_Female.vrm',
    sizeBytes: 17518216,
    tags: ['vroid', 'anime', 'feminino'],
  },
  {
    id: 'vroid-hair-sample-male',
    name: 'VRoid Hair Sample (Male)',
    description: 'Amostra de cabelo masculino do VRoid Studio.',
    author: 'VRoid / madjin/vrm-samples',
    sourceUrl: 'https://github.com/madjin/vrm-samples',
    category: 'vroid',
    downloadUrl: 'https://raw.githubusercontent.com/madjin/vrm-samples/master/vroid/beta/HairSample_Male.vrm',
    fileName: 'HairSample_Male.vrm',
    sizeBytes: 18481892,
    tags: ['vroid', 'anime', 'masculino'],
  },
  {
    id: 'mjmoonbow-skinnie-15',
    name: 'Skinnie 1.5',
    description: 'Personagem fantasioso estilizado com textura pintada.',
    author: 'MJMoonbow / VRMavatars',
    sourceUrl: 'https://github.com/MJMoonbow/VRMavatars',
    category: 'fantasy',
    downloadUrl: 'https://raw.githubusercontent.com/MJMoonbow/VRMavatars/main/skinnie1_5.vrm',
    fileName: 'skinnie1_5.vrm',
    previewUrl: 'https://raw.githubusercontent.com/MJMoonbow/VRMavatars/main/skinnie1.5.png',
    sizeBytes: 1349568,
    tags: ['fantasia', 'estilizado'],
  },
  {
    id: 'mjmoonbow-skinnie-31',
    name: 'Skinnie 3.1',
    description: 'Personagem fantasioso estilizado com visual alternativo.',
    author: 'MJMoonbow / VRMavatars',
    sourceUrl: 'https://github.com/MJMoonbow/VRMavatars',
    category: 'fantasy',
    downloadUrl: 'https://raw.githubusercontent.com/MJMoonbow/VRMavatars/main/skinnie3_1.vrm',
    fileName: 'skinnie3_1.vrm',
    previewUrl: 'https://raw.githubusercontent.com/MJMoonbow/VRMavatars/main/skinnie3.1.png',
    sizeBytes: 2020588,
    tags: ['fantasia', 'estilizado'],
  },
  {
    id: 'mjmoonbow-skinnie-4',
    name: 'Skinnie 4',
    description: 'Personagem fantasioso estilizado em versão compacta.',
    author: 'MJMoonbow / VRMavatars',
    sourceUrl: 'https://github.com/MJMoonbow/VRMavatars',
    category: 'fantasy',
    downloadUrl: 'https://raw.githubusercontent.com/MJMoonbow/VRMavatars/main/skinnie4.vrm',
    fileName: 'skinnie4.vrm',
    previewUrl: 'https://raw.githubusercontent.com/MJMoonbow/VRMavatars/main/skinnie4.png',
    sizeBytes: 789936,
    tags: ['fantasia', 'estilizado'],
  },
]

export function formatByteSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0)
    return '0 MB'
  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** Downloads a catalog VRM and validates that the bytes are a glTF/VRM binary. */
export async function downloadCatalogModel(model: CatalogDisplayModel, options: DownloadCatalogModelOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch
  const response = await fetchImpl(model.downloadUrl, { signal: options.signal })
  if (!response.ok)
    throw new Error(`HTTP ${response.status}`)

  const headerLength = Number(response.headers.get('content-length'))
  const totalBytes = Number.isFinite(headerLength) && headerLength > 0 ? headerLength : model.sizeBytes
  let blob: Blob
  if (response.body) {
    const reader = response.body.getReader()
    const chunks: Uint8Array<ArrayBuffer>[] = []
    let received = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done)
        break
      chunks.push(new Uint8Array(value))
      received += value.byteLength
      options.onProgress?.(received, totalBytes)
    }
    blob = new Blob(chunks, { type: 'model/gltf-binary' })
  }
  else {
    blob = await response.blob()
    options.onProgress?.(blob.size, totalBytes)
  }

  if (blob.size === 0)
    throw new Error('arquivo vazio')

  const header = new Uint8Array(await blob.slice(0, 4).arrayBuffer())
  if (header.length < 4 || header[0] !== 0x67 || header[1] !== 0x6C || header[2] !== 0x54 || header[3] !== 0x46)
    throw new Error('o arquivo não é um VRM válido')

  return new File([blob], model.fileName, { type: 'model/gltf-binary' })
}
