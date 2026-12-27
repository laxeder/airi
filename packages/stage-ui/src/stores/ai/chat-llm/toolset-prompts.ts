import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { usePromptOverridesStore } from '../../prompts'

export interface LlmToolsetPromptContribution {
  id: string
  title?: string
  content?: string
  /** Prompt catalog id resolved at render time, so edits apply on the next request. */
  promptId?: string
}

function renderToolsetPrompts(prompts: LlmToolsetPromptContribution[], resolvePrompt?: (id: string) => string, header = '## Ferramentas') {
  const contentOf = (prompt: LlmToolsetPromptContribution) => prompt.promptId
    ? resolvePrompt?.(prompt.promptId) ?? ''
    : prompt.content ?? ''
  const activePrompts = prompts
    .map(prompt => ({ ...prompt, content: contentOf(prompt) }))
    .filter(prompt => prompt.content.trim().length > 0)
  if (activePrompts.length === 0) {
    return ''
  }

  const lines = header.trim().length > 0 ? [header, ''] : []

  for (const prompt of activePrompts) {
    if (prompt.title) {
      lines.push(`### ${prompt.title}`, '')
    }

    lines.push(prompt.content.trim())
    lines.push('')
  }

  return lines.join('\n').trim()
}

export const useLlmToolsetPromptsStore = defineStore('llm-toolset-prompts', () => {
  const promptOverrides = usePromptOverridesStore()
  const promptsByProvider = ref<Record<string, LlmToolsetPromptContribution[]>>({})

  function registerToolsetPrompts(provider: string, prompts: LlmToolsetPromptContribution[]) {
    promptsByProvider.value = {
      ...promptsByProvider.value,
      [provider]: structuredClone(prompts),
    }
  }

  function clearToolsetPrompts(provider: string) {
    const { [provider]: _removed, ...remaining } = promptsByProvider.value
    promptsByProvider.value = remaining
  }

  const activeToolsetPrompt = computed(() => renderToolsetPrompts(
    Object.values(promptsByProvider.value).flat(),
    id => promptOverrides.resolve(id),
    promptOverrides.resolve('chat.toolset-header'),
  ))

  return {
    activeToolsetPrompt,
    clearToolsetPrompts,
    promptsByProvider,
    registerToolsetPrompts,
  }
})
