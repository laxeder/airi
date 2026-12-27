import { getPromptText } from '@proj-airi/stage-shared/prompts'

export type VisionWorkloadId = 'screen:interpret' | 'screen:understand' | 'screen:ocr' | 'screen:ui-automation' | 'tool:image'

export interface VisionWorkloadConfig {
  id: VisionWorkloadId
  label: string
  description: string
  prompt: string
}

const WORKLOAD_PROMPTS: Record<VisionWorkloadId, string> = {
  'screen:interpret': 'vision.screen-interpret',
  'screen:understand': 'vision.screen-understand',
  'screen:ocr': 'vision.screen-ocr',
  'screen:ui-automation': 'vision.screen-ui-automation',
  'tool:image': 'vision.tool-image',
}

export const VISION_WORKLOADS: VisionWorkloadConfig[] = [
  {
    id: 'screen:interpret',
    label: 'Interpretar tela',
    description: 'Resume o que está na tela e o estado relevante da interface.',
    prompt: getPromptText(WORKLOAD_PROMPTS['screen:interpret']),
  },
  {
    id: 'screen:understand',
    label: 'Entender tela',
    description: 'Explica a intenção da tela e as principais tarefas.',
    prompt: getPromptText(WORKLOAD_PROMPTS['screen:understand']),
  },
  {
    id: 'screen:ocr',
    label: 'Foco em OCR',
    description: 'Extrai texto legível da tela.',
    prompt: getPromptText(WORKLOAD_PROMPTS['screen:ocr']),
  },
  {
    id: 'screen:ui-automation',
    label: 'Automação de interface',
    description: 'Descreve elementos acionáveis da interface para automação.',
    prompt: getPromptText(WORKLOAD_PROMPTS['screen:ui-automation']),
  },
  {
    id: 'tool:image',
    label: 'Imagem de ferramenta',
    description: 'Descreve uma imagem de resultado de ferramenta, como uma captura de tela, para um modelo de chat que não consegue vê-la.',
    prompt: getPromptText(WORKLOAD_PROMPTS['tool:image']),
  },
]

export function getVisionWorkload(id: VisionWorkloadId) {
  const workload = VISION_WORKLOADS.find(entry => entry.id === id) || VISION_WORKLOADS[0]
  return { ...workload, prompt: getPromptText(WORKLOAD_PROMPTS[workload.id]) }
}
