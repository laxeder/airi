import type { PromptOverrides, PromptVariables } from '@proj-airi/stage-shared/prompts'

import { PROMPT_DEFINITIONS, PROMPT_OVERRIDES_SETTING, renderPromptTemplate } from '@proj-airi/stage-shared/prompts'
import { useProfileSetting } from '@proj-airi/stage-shared/storage'
import { defineStore } from 'pinia'
import { computed } from 'vue'

/**
 * Reactive prompt overrides shared by every settings page and runtime store.
 * An empty string or a removed key means "use the pt-BR default".
 */
export const usePromptOverridesStore = defineStore('prompt-overrides', () => {
  const overrides = useProfileSetting<PromptOverrides>(PROMPT_OVERRIDES_SETTING, {})

  const definitions = PROMPT_DEFINITIONS
  const overriddenIds = computed(() => new Set(
    Object.entries(overrides.value)
      .filter(([, value]) => typeof value === 'string' && value.trim().length > 0)
      .map(([id]) => id),
  ))

  function getOverride(id: string): string | undefined {
    const value = overrides.value[id]
    return typeof value === 'string' && value.trim().length > 0 ? value : undefined
  }

  function resolve(id: string, variables?: PromptVariables): string {
    const definition = PROMPT_DEFINITIONS.find(entry => entry.id === id)
    const template = getOverride(id) ?? definition?.defaultText ?? ''
    return renderPromptTemplate(template, variables)
  }

  function setOverride(id: string, text: string) {
    const next = { ...overrides.value }
    const definition = PROMPT_DEFINITIONS.find(entry => entry.id === id)
    if (!text.trim() || text === definition?.defaultText)
      delete next[id]
    else
      next[id] = text
    overrides.value = next
  }

  function resetOverride(id: string) {
    const next = { ...overrides.value }
    delete next[id]
    overrides.value = next
  }

  function resetAll() {
    overrides.value = {}
  }

  return {
    definitions,
    overrides,
    overriddenIds,
    getOverride,
    setOverride,
    resetOverride,
    resetAll,
    resolve,
  }
})
