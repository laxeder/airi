import { describe, expect, it } from 'vitest'

import { getDefaultPromptText, getPromptText, hasPromptOverride, isPromptDisabled, isPromptOverridden } from './index'

const FORMAT_RULES_ID = 'chat.format-rules'

describe('prompt overrides', () => {
  it('uses the pt-BR default when there is no override', () => {
    const text = getPromptText(FORMAT_RULES_ID, undefined, {})

    expect(text).toBe(getDefaultPromptText(FORMAT_RULES_ID))
    expect(text).toContain('matemática inline')
    expect(hasPromptOverride(FORMAT_RULES_ID, {})).toBe(false)
    expect(isPromptDisabled(FORMAT_RULES_ID, {})).toBe(false)
    expect(isPromptOverridden(FORMAT_RULES_ID, {})).toBe(false)
  })

  it('treats an explicit empty override as disabled and returns no prompt text', () => {
    const overrides = { [FORMAT_RULES_ID]: '' }

    expect(getPromptText(FORMAT_RULES_ID, undefined, overrides)).toBe('')
    expect(hasPromptOverride(FORMAT_RULES_ID, overrides)).toBe(true)
    expect(isPromptDisabled(FORMAT_RULES_ID, overrides)).toBe(true)
    expect(isPromptOverridden(FORMAT_RULES_ID, overrides)).toBe(true)
  })

  it('treats a whitespace-only override as disabled too', () => {
    const overrides = { [FORMAT_RULES_ID]: '   \n\t ' }

    expect(getPromptText(FORMAT_RULES_ID, undefined, overrides)).toBe('')
    expect(isPromptDisabled(FORMAT_RULES_ID, overrides)).toBe(true)
  })

  it('renders placeholders in a non-empty custom override', () => {
    const overrides = { 'chat.voice-context': 'Ouvi: {{context}}' }

    expect(getPromptText('chat.voice-context', { context: 'olá' }, overrides)).toBe('Ouvi: olá')
  })

  it('does not mark an override equal to the default as overridden', () => {
    const overrides = { [FORMAT_RULES_ID]: getDefaultPromptText(FORMAT_RULES_ID) }

    expect(isPromptOverridden(FORMAT_RULES_ID, overrides)).toBe(false)
  })
})
