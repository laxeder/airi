export type CatalogModelCategory = 'anime' | 'vroid' | 'fantasy' | 'other'
export type CatalogModelFormat = 'vrm' | 'live2d-zip'

export interface CatalogFileSource {
  baseUrl: string
  paths: string[]
}

export interface CatalogDisplayModel {
  id: string
  name: string
  description: string
  author: string
  sourceUrl: string
  category: CatalogModelCategory
  format: CatalogModelFormat
  downloadUrl?: string
  files?: CatalogFileSource
  fileName: string
  previewUrl?: string
  sizeBytes?: number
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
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
    format: 'vrm',
    downloadUrl: 'https://raw.githubusercontent.com/MJMoonbow/VRMavatars/main/skinnie4.vrm',
    fileName: 'skinnie4.vrm',
    previewUrl: 'https://raw.githubusercontent.com/MJMoonbow/VRMavatars/main/skinnie4.png',
    sizeBytes: 789936,
    tags: ['fantasia', 'estilizado'],
  },
  {
    id: 'pink-claw-clip-girl',
    name: 'Pink Claw-Clip Girl',
    description: 'Avatar VRM 1.0 de corpo inteiro com cabelo rosa, jaqueta branca e física de cabelo e saia.',
    author: 'H0541yomi',
    sourceUrl: 'https://github.com/H0541yomi/pink-vtuber',
    category: 'anime',
    format: 'vrm',
    downloadUrl: 'https://raw.githubusercontent.com/H0541yomi/pink-vtuber/main/out/pink_vtuber.vrm',
    fileName: 'pink_vtuber.vrm',
    previewUrl: 'https://raw.githubusercontent.com/H0541yomi/pink-vtuber/main/out/renders/thumbnail.png',
    sizeBytes: 26392912,
    tags: ['anime', 'feminino', 'vrm1', 'cc0'],
  },
  {
    id: 'anima-mio',
    name: 'Mio (Anima)',
    description: 'Personagem de anime gentil e tímida do projeto Anima.',
    author: 'Yun-0000 / Anima',
    sourceUrl: 'https://github.com/Yun-0000/Anima',
    category: 'anime',
    format: 'vrm',
    downloadUrl: 'https://raw.githubusercontent.com/Yun-0000/Anima/master/frontend/public/models/sample_a.vrm',
    fileName: 'Mio.vrm',
    previewUrl: 'https://raw.githubusercontent.com/Yun-0000/Anima/master/frontend/public/characters/mio.png',
    sizeBytes: 3754088,
    tags: ['anime', 'feminino'],
  },
  {
    id: 'anima-rin',
    name: 'Rin (Anima)',
    description: 'Personagem de anime brincalhona e espirituosa do projeto Anima.',
    author: 'Yun-0000 / Anima',
    sourceUrl: 'https://github.com/Yun-0000/Anima',
    category: 'anime',
    format: 'vrm',
    downloadUrl: 'https://raw.githubusercontent.com/Yun-0000/Anima/master/frontend/public/models/sample_b.vrm',
    fileName: 'Rin.vrm',
    previewUrl: 'https://raw.githubusercontent.com/Yun-0000/Anima/master/frontend/public/characters/rin.png',
    sizeBytes: 4196116,
    tags: ['anime', 'feminino'],
  },
  {
    id: 'anima-kai',
    name: 'Kai (Anima)',
    description: 'Personagem de anime calmo e tranquilo do projeto Anima.',
    author: 'Yun-0000 / Anima',
    sourceUrl: 'https://github.com/Yun-0000/Anima',
    category: 'anime',
    format: 'vrm',
    downloadUrl: 'https://raw.githubusercontent.com/Yun-0000/Anima/master/frontend/public/models/sample_c.vrm',
    fileName: 'Kai.vrm',
    previewUrl: 'https://raw.githubusercontent.com/Yun-0000/Anima/master/frontend/public/characters/kai.png',
    sizeBytes: 3438904,
    tags: ['anime', 'masculino'],
  },
  {
    id: 'soul-of-waifu-anime-girl',
    name: 'Anime Girl (Soul of Waifu)',
    description: 'Avatar VRM feminino de exemplo do projeto Soul of Waifu.',
    author: 'jofizcd / Soul of Waifu',
    sourceUrl: 'https://github.com/jofizcd/Soul-of-Waifu',
    category: 'anime',
    format: 'vrm',
    downloadUrl: 'https://raw.githubusercontent.com/jofizcd/Soul-of-Waifu/main/assets/emotions/vrm/Anime%20Girl.vrm',
    fileName: 'Anime Girl.vrm',
    sizeBytes: 18040248,
    tags: ['anime', 'feminino'],
  },
  {
    id: 'soul-of-waifu-anime-man',
    name: 'Anime Man (Soul of Waifu)',
    description: 'Avatar VRM masculino de exemplo do projeto Soul of Waifu.',
    author: 'jofizcd / Soul of Waifu',
    sourceUrl: 'https://github.com/jofizcd/Soul-of-Waifu',
    category: 'anime',
    format: 'vrm',
    downloadUrl: 'https://raw.githubusercontent.com/jofizcd/Soul-of-Waifu/main/assets/emotions/vrm/Anime%20Man.vrm',
    fileName: 'Anime Man.vrm',
    sizeBytes: 17374756,
    tags: ['anime', 'masculino'],
  },
  {
    id: 'ump45',
    name: 'UMP45',
    description: 'Avatar VRM de estilo anime baseado em UMP45.',
    author: 'jutaApa',
    sourceUrl: 'https://github.com/jutaApa/VRM-model',
    category: 'anime',
    format: 'vrm',
    downloadUrl: 'https://raw.githubusercontent.com/jutaApa/VRM-model/main/UMP45.vrm',
    fileName: 'UMP45.vrm',
    sizeBytes: 16901800,
    tags: ['anime', 'feminino'],
  },
  {
    id: 'live2d-haru',
    name: 'Haru (Live2D)',
    description: 'Modelo oficial de amostra Live2D Cubism com muitas expressões e movimentos.',
    author: 'Live2D / CubismWebSamples',
    sourceUrl: 'https://github.com/Live2D/CubismWebSamples',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Haru/',
      paths: [
        'expressions/F01.exp3.json',
        'expressions/F02.exp3.json',
        'expressions/F03.exp3.json',
        'expressions/F04.exp3.json',
        'expressions/F05.exp3.json',
        'expressions/F06.exp3.json',
        'expressions/F07.exp3.json',
        'expressions/F08.exp3.json',
        'Haru.2048/texture_00.png',
        'Haru.2048/texture_01.png',
        'Haru.cdi3.json',
        'Haru.moc3',
        'Haru.model3.json',
        'Haru.physics3.json',
        'Haru.pose3.json',
        'Haru.userdata3.json',
        'motions/haru_g_idle.motion3.json',
        'motions/haru_g_m01.motion3.json',
        'motions/haru_g_m02.motion3.json',
        'motions/haru_g_m03.motion3.json',
        'motions/haru_g_m04.motion3.json',
        'motions/haru_g_m05.motion3.json',
        'motions/haru_g_m06.motion3.json',
        'motions/haru_g_m07.motion3.json',
        'motions/haru_g_m08.motion3.json',
        'motions/haru_g_m09.motion3.json',
        'motions/haru_g_m10.motion3.json',
        'motions/haru_g_m11.motion3.json',
        'motions/haru_g_m12.motion3.json',
        'motions/haru_g_m13.motion3.json',
        'motions/haru_g_m14.motion3.json',
        'motions/haru_g_m15.motion3.json',
        'motions/haru_g_m16.motion3.json',
        'motions/haru_g_m17.motion3.json',
        'motions/haru_g_m18.motion3.json',
        'motions/haru_g_m19.motion3.json',
        'motions/haru_g_m20.motion3.json',
        'motions/haru_g_m21.motion3.json',
        'motions/haru_g_m22.motion3.json',
        'motions/haru_g_m23.motion3.json',
        'motions/haru_g_m24.motion3.json',
        'motions/haru_g_m25.motion3.json',
        'motions/haru_g_m26.motion3.json',
        'sounds/haru_Info_04.wav',
        'sounds/haru_Info_14.wav',
        'sounds/haru_normal_6.wav',
        'sounds/haru_talk_13.wav',
      ],
    },
    fileName: 'Haru.zip',
    sizeBytes: 4277148,
    tags: ['live2d', 'oficial', 'amostra', 'feminino'],
  },
  {
    id: 'live2d-hiyori',
    name: 'Hiyori (Live2D)',
    description: 'Modelo oficial de amostra Live2D Cubism com movimentos básicos.',
    author: 'Live2D / CubismWebSamples',
    sourceUrl: 'https://github.com/Live2D/CubismWebSamples',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Hiyori/',
      paths: [
        'Hiyori.2048/texture_00.png',
        'Hiyori.2048/texture_01.png',
        'Hiyori.cdi3.json',
        'Hiyori.moc3',
        'Hiyori.model3.json',
        'Hiyori.physics3.json',
        'Hiyori.pose3.json',
        'Hiyori.userdata3.json',
        'motions/Hiyori_m01.motion3.json',
        'motions/Hiyori_m02.motion3.json',
        'motions/Hiyori_m03.motion3.json',
        'motions/Hiyori_m04.motion3.json',
        'motions/Hiyori_m05.motion3.json',
        'motions/Hiyori_m06.motion3.json',
        'motions/Hiyori_m07.motion3.json',
        'motions/Hiyori_m08.motion3.json',
        'motions/Hiyori_m09.motion3.json',
        'motions/Hiyori_m10.motion3.json',
      ],
    },
    fileName: 'Hiyori.zip',
    sizeBytes: 4923918,
    tags: ['live2d', 'oficial', 'amostra', 'feminino'],
  },
  {
    id: 'live2d-mao',
    name: 'Mao (Live2D)',
    description: 'Modelo oficial de amostra Live2D Cubism com expressões e movimentos.',
    author: 'Live2D / CubismWebSamples',
    sourceUrl: 'https://github.com/Live2D/CubismWebSamples',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Mao/',
      paths: [
        'expressions/exp_01.exp3.json',
        'expressions/exp_02.exp3.json',
        'expressions/exp_03.exp3.json',
        'expressions/exp_04.exp3.json',
        'expressions/exp_05.exp3.json',
        'expressions/exp_06.exp3.json',
        'expressions/exp_07.exp3.json',
        'expressions/exp_08.exp3.json',
        'Mao.2048/texture_00.png',
        'Mao.cdi3.json',
        'Mao.moc3',
        'Mao.model3.json',
        'Mao.physics3.json',
        'Mao.pose3.json',
        'motions/mtn_01.motion3.json',
        'motions/mtn_02.motion3.json',
        'motions/mtn_03.motion3.json',
        'motions/mtn_04.motion3.json',
        'motions/sample_01.motion3.json',
        'motions/special_01.motion3.json',
        'motions/special_02.motion3.json',
        'motions/special_03.motion3.json',
      ],
    },
    fileName: 'Mao.zip',
    sizeBytes: 4321713,
    tags: ['live2d', 'oficial', 'amostra', 'feminino'],
  },
  {
    id: 'live2d-mark',
    name: 'Mark (Live2D)',
    description: 'Modelo oficial de amostra Live2D Cubism leve e simples.',
    author: 'Live2D / CubismWebSamples',
    sourceUrl: 'https://github.com/Live2D/CubismWebSamples',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Mark/',
      paths: [
        'Mark.2048/texture_00.png',
        'Mark.cdi3.json',
        'Mark.moc3',
        'Mark.model3.json',
        'Mark.physics3.json',
        'Mark.userdata3.json',
        'motions/mark_m01.motion3.json',
        'motions/mark_m02.motion3.json',
        'motions/mark_m03.motion3.json',
        'motions/mark_m04.motion3.json',
        'motions/mark_m05.motion3.json',
        'motions/mark_m06.motion3.json',
      ],
    },
    fileName: 'Mark.zip',
    sizeBytes: 691046,
    tags: ['live2d', 'oficial', 'amostra', 'masculino'],
  },
  {
    id: 'live2d-natori',
    name: 'Natori (Live2D)',
    description: 'Modelo oficial de amostra Live2D Cubism com expressões faciais variadas.',
    author: 'Live2D / CubismWebSamples',
    sourceUrl: 'https://github.com/Live2D/CubismWebSamples',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Natori/',
      paths: [
        'exp/Angry.exp3.json',
        'exp/Blushing.exp3.json',
        'exp/exp_01.exp3.json',
        'exp/exp_02.exp3.json',
        'exp/exp_03.exp3.json',
        'exp/exp_04.exp3.json',
        'exp/exp_05.exp3.json',
        'exp/Normal.exp3.json',
        'exp/Sad.exp3.json',
        'exp/Smile.exp3.json',
        'exp/Surprised.exp3.json',
        'motions/mtn_00.motion3.json',
        'motions/mtn_01.motion3.json',
        'motions/mtn_02.motion3.json',
        'motions/mtn_03.motion3.json',
        'motions/mtn_04.motion3.json',
        'motions/mtn_05.motion3.json',
        'motions/mtn_06.motion3.json',
        'motions/mtn_07.motion3.json',
        'Natori.2048/texture_00.png',
        'Natori.cdi3.json',
        'Natori.moc3',
        'Natori.model3.json',
        'Natori.physics3.json',
        'Natori.pose3.json',
      ],
    },
    fileName: 'Natori.zip',
    sizeBytes: 3485976,
    tags: ['live2d', 'oficial', 'amostra', 'feminino'],
  },
  {
    id: 'live2d-ren',
    name: 'Ren (Live2D)',
    description: 'Modelo oficial de amostra Live2D Cubism com movimentos e expressões.',
    author: 'Live2D / CubismWebSamples',
    sourceUrl: 'https://github.com/Live2D/CubismWebSamples',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Ren/',
      paths: [
        'expressions/exp_01.exp3.json',
        'expressions/exp_02.exp3.json',
        'expressions/exp_03.exp3.json',
        'expressions/exp_04.exp3.json',
        'expressions/exp_05.exp3.json',
        'motions/mtn_01.motion3.json',
        'motions/mtn_02.motion3.json',
        'motions/mtn_03.motion3.json',
        'Ren.2048/texture_00.png',
        'Ren.cdi3.json',
        'Ren.moc3',
        'Ren.model3.json',
        'Ren.physics3.json',
      ],
    },
    fileName: 'Ren.zip',
    sizeBytes: 2530402,
    tags: ['live2d', 'oficial', 'amostra', 'masculino'],
  },
  {
    id: 'live2d-rice',
    name: 'Rice (Live2D)',
    description: 'Modelo oficial de amostra Live2D Cubism com movimentos básicos.',
    author: 'Live2D / CubismWebSamples',
    sourceUrl: 'https://github.com/Live2D/CubismWebSamples',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Rice/',
      paths: [
        'motions/idle.motion3.json',
        'motions/mtn_01.motion3.json',
        'motions/mtn_02.motion3.json',
        'motions/mtn_03.motion3.json',
        'Rice.2048/texture_00.png',
        'Rice.2048/texture_01.png',
        'Rice.cdi3.json',
        'Rice.moc3',
        'Rice.model3.json',
        'Rice.physics3.json',
      ],
    },
    fileName: 'Rice.zip',
    sizeBytes: 3152599,
    tags: ['live2d', 'oficial', 'amostra', 'feminino'],
  },
  {
    id: 'live2d-wanko',
    name: 'Wanko (Live2D)',
    description: 'Modelo oficial de amostra Live2D Cubism em estilo cachorrinho.',
    author: 'Live2D / CubismWebSamples',
    sourceUrl: 'https://github.com/Live2D/CubismWebSamples',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Live2D/CubismWebSamples/develop/Samples/Resources/Wanko/',
      paths: [
        'motions/idle_01.motion3.json',
        'motions/idle_02.motion3.json',
        'motions/idle_03.motion3.json',
        'motions/idle_04.motion3.json',
        'motions/shake_01.motion3.json',
        'motions/shake_02.motion3.json',
        'motions/touch_01.motion3.json',
        'motions/touch_02.motion3.json',
        'motions/touch_03.motion3.json',
        'motions/touch_04.motion3.json',
        'motions/touch_05.motion3.json',
        'motions/touch_06.motion3.json',
        'Wanko.1024/texture_00.png',
        'Wanko.cdi3.json',
        'Wanko.moc3',
        'Wanko.model3.json',
        'Wanko.physics3.json',
      ],
    },
    fileName: 'Wanko.zip',
    sizeBytes: 765549,
    tags: ['live2d', 'oficial', 'amostra', 'outros'],
  },
  {
    id: 'live2d-senko',
    name: 'Senko (Live2D)',
    description: 'Modelo Live2D Cubism da personagem Senko com movimentos de idle, canto e sono.',
    author: 'Eikanya / Live2d-model',
    sourceUrl: 'https://github.com/Eikanya/Live2d-model',
    category: 'anime',
    format: 'live2d-zip',
    files: {
      baseUrl: 'https://raw.githubusercontent.com/Eikanya/Live2d-model/master/Live2D/Senko_Normals/',
      paths: [
        'senko.model3.json',
        'senko.physics3.json',
        'senko_normal.moc3',
        'senko_normal.4096/texture_00.png',
        'motions/Anim_1.motion3.json',
        'motions/Idle.motion3.json',
        'motions/Singing.motion3.json',
        'motions/Sleeping.motion3.json',
      ],
    },
    fileName: 'Senko.zip',
    sizeBytes: 8134610,
    tags: ['live2d', 'anime', 'feminino', 'kemonomimi'],
  },
]

export function formatByteSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0)
    return '0 MB'
  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function hasMagic(bytes: Uint8Array, magic: number[]) {
  return magic.every((value, index) => bytes[index] === value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizeFileName(value: string) {
  return value.trim().replace(/[\\/:*?"<>|]/g, '_') || 'avatar'
}

/** Resolves a path from a catalog manifest against the repository raw base URL. */
function resolveManifestUrl(value: string, baseUrl: string) {
  if (/^https?:\/\//.test(value))
    return value
  return `${baseUrl}${value.replace(/^\//, '')}`
}

export const UVI_AVATARS_MANIFEST_URL = 'https://raw.githubusercontent.com/uviapp/uvi-avatars/main/index.json'
export const UVI_AVATARS_BASE_URL = 'https://raw.githubusercontent.com/uviapp/uvi-avatars/main/'

/** Maps the remote uvi-avatars index into catalog entries. Invalid entries are skipped. */
export function mapUviAvatarsManifest(manifest: unknown): CatalogDisplayModel[] {
  if (!isRecord(manifest) || !Array.isArray(manifest.avatars))
    return []

  const entries: CatalogDisplayModel[] = []
  for (const item of manifest.avatars) {
    if (!isRecord(item))
      continue
    const { id, name, vrm } = item
    if (typeof id !== 'string' || typeof name !== 'string' || typeof vrm !== 'string')
      continue
    if (!id || !name || !vrm)
      continue

    const license = isRecord(item.license) ? item.license : undefined
    const author = typeof item.author === 'string' && item.author
      ? item.author
      : typeof license?.author === 'string' && license.author
        ? license.author
        : 'uvi-avatars'
    entries.push({
      id: `uvi-${id}`,
      name,
      description: 'Avatar VRM público do catálogo uvi-avatars (VRoid).',
      author,
      sourceUrl: typeof item.source === 'string' && item.source
        ? item.source
        : 'https://github.com/uviapp/uvi-avatars',
      category: 'vroid',
      format: 'vrm',
      downloadUrl: resolveManifestUrl(vrm, UVI_AVATARS_BASE_URL),
      fileName: `${sanitizeFileName(name)}.vrm`,
      previewUrl: typeof item.thumbnail === 'string' && item.thumbnail
        ? resolveManifestUrl(item.thumbnail, UVI_AVATARS_BASE_URL)
        : undefined,
      tags: ['anime', 'vroid', 'vrm'],
    })
  }
  return entries
}

/** Downloads a catalog model and validates the resulting VRM or Live2D ZIP. */
export async function downloadCatalogModel(model: CatalogDisplayModel, options: DownloadCatalogModelOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch

  if (model.files) {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    let received = 0
    const total = model.sizeBytes ?? 0
    for (const path of model.files.paths) {
      const response = await fetchImpl(`${model.files.baseUrl}${encodeURI(path)}`, { signal: options.signal })
      if (!response.ok)
        throw new Error(`HTTP ${response.status} em ${path}`)
      const blob = await response.blob()
      zip.file(path, blob)
      received += blob.size
      options.onProgress?.(received, Math.max(total, received))
    }
    const blob = await zip.generateAsync({ type: 'blob' })
    const header = new Uint8Array(await blob.slice(0, 4).arrayBuffer())
    if (!hasMagic(header, [0x50, 0x4B, 0x03, 0x04]))
      throw new Error('o arquivo não é um ZIP Live2D válido')
    return new File([blob], model.fileName, { type: 'application/zip' })
  }

  if (!model.downloadUrl)
    throw new Error('modelo sem URL de download')

  const response = await fetchImpl(model.downloadUrl, { signal: options.signal })
  if (!response.ok)
    throw new Error(`HTTP ${response.status}`)

  const headerLength = Number(response.headers.get('content-length'))
  const totalBytes = Number.isFinite(headerLength) && headerLength > 0 ? headerLength : (model.sizeBytes ?? 0)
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
    blob = new Blob(chunks, { type: model.format === 'vrm' ? 'model/gltf-binary' : 'application/zip' })
  }
  else {
    blob = await response.blob()
    options.onProgress?.(blob.size, totalBytes)
  }

  if (blob.size === 0)
    throw new Error('arquivo vazio')

  const header = new Uint8Array(await blob.slice(0, 4).arrayBuffer())
  if (model.format === 'vrm') {
    if (!hasMagic(header, [0x67, 0x6C, 0x54, 0x46]))
      throw new Error('o arquivo não é um VRM válido')
  }
  else if (!hasMagic(header, [0x50, 0x4B, 0x03, 0x04])) {
    throw new Error('o arquivo não é um ZIP Live2D válido')
  }

  return new File(
    [blob],
    model.fileName,
    { type: model.format === 'vrm' ? 'model/gltf-binary' : 'application/zip' },
  )
}
