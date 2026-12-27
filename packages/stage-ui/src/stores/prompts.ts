import type { PromptOverrides, PromptVariables } from '@proj-airi/stage-shared/prompts'

import { getPromptText, PROMPT_DEFINITION_BY_ID, PROMPT_DEFINITIONS, PROMPT_OVERRIDES_SETTING } from '@proj-airi/stage-shared/prompts'
import { useProfileSetting } from '@proj-airi/stage-shared/storage'
import { defineStore } from 'pinia'
import { computed } from 'vue'

/**
 * Reactive prompt overrides shared by every settings page and runtime store.
 * A missing key uses the pt-BR default; an explicit empty string disables the inject entirely.
 */
export const usePromptOverridesStore = defineStore('prompt-overrides', () => {
  const overrides = useProfileSetting<PromptOverrides>(PROMPT_OVERRIDES_SETTING, {})

  const definitions = PROMPT_DEFINITIONS
  const overriddenIds = computed(() => new Set(
    Object.entries(overrides.value)
      .filter(([id, value]) => typeof value === 'string' && value !== PROMPT_DEFINITION_BY_ID.get(id)?.defaultText)
      .map(([id]) => id),
  ))
  const disabledIds = computed(() => new Set(
    Object.entries(overrides.value)
      .filter(([, value]) => typeof value === 'string' && value.trim().length === 0)
      .map(([id]) => id),
  ))

  function hasOverride(id: string): boolean {
    return Object.hasOwn(overrides.value, id) && typeof overrides.value[id] === 'string'
  }

  function getOverride(id: string): string | undefined {
    return hasOverride(id) ? overrides.value[id] : undefined
  }

  function isDisabled(id: string): boolean {
    return hasOverride(id) && overrides.value[id].trim().length === 0
  }

  function resolve(id: string, variables?: PromptVariables): string {
    return getPromptText(id, variables, overrides.value)
  }

  function setOverride(id: string, text: string) {
    const next = { ...overrides.value }
    const definition = PROMPT_DEFINITION_BY_ID.get(id)
    if (definition && text === definition.defaultText)
      delete next[id]
    else
      next[id] = text.trim().length === 0 ? '' : text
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
    disabledIds,
    hasOverride,
    getOverride,
    isDisabled,
    setOverride,
    resetOverride,
    resetAll,
    resolve,
  }
})
