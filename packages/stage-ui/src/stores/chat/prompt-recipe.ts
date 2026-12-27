import type { Recipe } from '@proj-airi/core-agent'
import type { PromptVariables } from '@proj-airi/stage-shared/prompts'

import { getDefaultPromptText, getPromptText } from '@proj-airi/stage-shared/prompts'

type PromptResolver = (id: string, variables?: PromptVariables) => string

/** Format rules that the chat renderer needs from every reply (kept for compatibility; live text comes from the prompt catalog). */
export const CHAT_FORMAT_RULES = getDefaultPromptText('chat.format-rules')

/**
 * Builds the system prompt of one run: format rules, then the identity of the run's persona.
 *
 * Use when:
 * - A chat run starts. Identity is read for its persona then, so history never stores it.
 */
export function composeSystemPrompt(identity: string, resolve: PromptResolver = (id, variables) => getPromptText(id, variables)) {
  return [resolve('chat.format-rules'), identity]
    .filter(part => part.trim().length > 0)
    .join('')
}

/**
 * Prompt part of a session that is a recipe's own space. It follows the identity and stays the same for every run there, so the prefix stays cacheable.
 * The manual of the recipe comes with the task message (see `recipeManualOf`). The recipe reports a result to the conversation.
 */
export function composeRecipeSpacePrompt(recipe: Recipe, resolve: PromptResolver = (id, variables) => getPromptText(id, variables)) {
  const purpose = recipe.description.trim() ? `\n\nPropósito: ${recipe.description.trim()}` : ''
  const text = resolve('chat.recipe-space', { name: recipe.name, purpose })
  return text.trim().length > 0 ? text : ''
}
