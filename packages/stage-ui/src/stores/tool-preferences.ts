import { defineProfileSetting, useProfileSetting } from '@proj-airi/stage-shared/storage'
import { defineStore } from 'pinia'

import { useAiriCardStore } from './modules/airi-card'

defineProfileSetting('tools', 'disabled', { syncGroup: 'preferences' })

/**
 * Tool enablement at two scopes:
 * - global: the default of every character;
 * - character: an override stored on the card (`extensions.airi.tools.overrides`).
 *
 * A character override beats the global switch. Removing the override makes the
 * character follow the global switch again.
 */
export const useToolPreferencesStore = defineStore('tool-preferences', () => {
  const cards = useAiriCardStore()
  const globalDisabled = useProfileSetting<Record<string, boolean>>('tools.disabled', {}, { listenToChanges: false })

  function isGloballyEnabled(name: string) {
    return globalDisabled.value?.[name] !== true
  }

  function setGlobalEnabled(name: string, enabled: boolean) {
    const next = { ...globalDisabled.value }
    if (enabled)
      delete next[name]
    else
      next[name] = true
    globalDisabled.value = next
  }

  function characterOverride(characterId: string | undefined, name: string) {
    if (!characterId)
      return undefined
    const value = cards.cards.get(characterId)?.extensions.airi.tools?.overrides?.[name]
    return typeof value === 'boolean' ? value : undefined
  }

  function isEnabled(name: string, characterId?: string) {
    const override = characterOverride(characterId, name)
    return override !== undefined ? override : isGloballyEnabled(name)
  }

  async function setCharacterEnabled(characterId: string, name: string, enabled: boolean | undefined) {
    const card = cards.getCard(characterId)
    if (!card)
      return false

    const overrides = { ...card.extensions.airi.tools?.overrides }
    if (enabled === undefined)
      delete overrides[name]
    else
      overrides[name] = enabled

    const airi = { ...card.extensions.airi }
    if (Object.keys(overrides).length > 0)
      airi.tools = { overrides }
    else
      delete airi.tools

    return await cards.updateCard(characterId, {
      ...card,
      extensions: {
        ...card.extensions,
        airi,
      },
    })
  }

  /** Removes every override of one character, so it follows the global switches again. */
  async function clearCharacterOverrides(characterId: string) {
    const card = cards.getCard(characterId)
    if (!card || !card.extensions.airi.tools)
      return false

    const airi = { ...card.extensions.airi }
    delete airi.tools
    return await cards.updateCard(characterId, {
      ...card,
      extensions: {
        ...card.extensions,
        airi,
      },
    })
  }

  return {
    characterOverride,
    clearCharacterOverrides,
    globalDisabled,
    isEnabled,
    isGloballyEnabled,
    setCharacterEnabled,
    setGlobalEnabled,
  }
}, {
  synced: {
    actions: ['setGlobalEnabled', 'setCharacterEnabled', 'clearCharacterOverrides'],
    state: true,
  },
})
