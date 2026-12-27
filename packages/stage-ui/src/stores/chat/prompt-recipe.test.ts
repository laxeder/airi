import { describe, expect, it } from 'vitest'

import { composeRecipeSpacePrompt, composeSystemPrompt } from './prompt-recipe'

describe('chat prompt recipe', () => {
  // https://github.com/moeru-ai/airi/discussions/2239
  it('adds the AIRI chat math syntax before the identity', () => {
    const content = composeSystemPrompt('You are AIRI.')

    expect(content).toContain('Use $$...$$ para matemática inline.')
    expect(content).toContain('Use um bloco $$ multilinha separado para cada equação de exibição.')
    expect(content).toContain('Use uma cerca latex para uma lista de equações independentes de uma linha.')
    expect(content).toContain('Use uma cerca math para uma equação multilinha ou ambiente LaTeX.')
    expect(content).toContain('Não use cifrões simples como delimitadores de matemática.')
    expect(content).not.toContain('eg: $ x^3 $')
    expect(content.endsWith('You are AIRI.')).toBe(true)
  })
  // A recipe runs in its own session. Its manual comes with the task message, so the prefix stays the same for each run.
  it('describes a task recipe space', () => {
    const recipe = { id: 'user:look', name: 'Look', description: '', instructions: 'Read the screen slot.', keywords: [], source: 'user' as const, enabled: true, approved: true }

    expect(composeRecipeSpacePrompt(recipe)).toContain('Sua resposta é o resultado da receita')
    expect(composeRecipeSpacePrompt(recipe)).not.toContain('Read the screen slot.')
    expect(composeRecipeSpacePrompt({ ...recipe, description: 'Checks on the owner late at night.' }))
      .toContain('Propósito: Checks on the owner late at night.')
  })

  it('ignores prompts disabled with an empty override', () => {
    const recipe = { id: 'user:look', name: 'Look', description: 'Checa a tela.', instructions: 'Read the screen slot.', keywords: [], source: 'user' as const, enabled: true, approved: true }

    expect(composeSystemPrompt('Identidade da persona', () => '')).toBe('Identidade da persona')
    expect(composeRecipeSpacePrompt(recipe, () => '')).toBe('')
  })
})
