import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useAiriRuntimePrompt } from './use-airi-runtime-prompt'

describe('useAiriRuntimePrompt', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('assembles the pt-BR emotion, action and emoji prompt', () => {
    const prompt = useAiriRuntimePrompt().value

    expect(prompt).toContain('As emoções disponíveis')
    expect(prompt).toContain('As ações disponíveis')
    expect(prompt).toContain('Não use emojis')
    expect(prompt).toContain('- happy ')
  })
})
