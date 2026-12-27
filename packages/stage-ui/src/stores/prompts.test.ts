import type { PromptOverrides } from '@proj-airi/stage-shared/prompts'

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

const storedOverrides = ref<PromptOverrides>({})

vi.mock('@proj-airi/stage-shared/storage', async (importOriginal) => {
  const original = await importOriginal<typeof import('@proj-airi/stage-shared/storage')>()
  return {
    ...original,
    useProfileSetting: () => storedOverrides,
  }
})

// eslint-disable-next-line import/first
import { usePromptOverridesStore } from './prompts'

const FORMAT_RULES_ID = 'chat.format-rules'

describe('usePromptOverridesStore', () => {
  beforeEach(() => {
    storedOverrides.value = {}
    setActivePinia(createPinia())
  })

  it('saves an empty override to disable the prompt and persists the empty string', () => {
    const store = usePromptOverridesStore()

    store.setOverride(FORMAT_RULES_ID, '')

    expect(storedOverrides.value[FORMAT_RULES_ID]).toBe('')
    expect(store.getOverride(FORMAT_RULES_ID)).toBe('')
    expect(store.hasOverride(FORMAT_RULES_ID)).toBe(true)
    expect(store.isDisabled(FORMAT_RULES_ID)).toBe(true)
    expect(store.overriddenIds.has(FORMAT_RULES_ID)).toBe(true)
    expect(store.disabledIds.has(FORMAT_RULES_ID)).toBe(true)
    expect(store.resolve(FORMAT_RULES_ID)).toBe('')
  })

  it('normalizes a whitespace-only override to an empty disabling override', () => {
    const store = usePromptOverridesStore()

    store.setOverride(FORMAT_RULES_ID, '  \n  ')

    expect(storedOverrides.value[FORMAT_RULES_ID]).toBe('')
    expect(store.resolve(FORMAT_RULES_ID)).toBe('')
  })

  it('restores the default when the override is removed or equals the default', () => {
    const store = usePromptOverridesStore()
    const defaultText = store.definitions.find(definition => definition.id === FORMAT_RULES_ID)!.defaultText

    store.setOverride(FORMAT_RULES_ID, '')
    store.resetOverride(FORMAT_RULES_ID)

    expect(store.hasOverride(FORMAT_RULES_ID)).toBe(false)
    expect(store.resolve(FORMAT_RULES_ID)).toBe(defaultText)

    store.setOverride(FORMAT_RULES_ID, defaultText)
    expect(store.hasOverride(FORMAT_RULES_ID)).toBe(false)
  })
})
