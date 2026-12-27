import type { Recipe } from '../recipes'

import { errorMessageFrom } from '@moeru/std'
import { readJsonReply } from '@proj-airi/agents'

import { useTextGeneration } from '../../composables/text-generation'
import { useCharacterRuntimeConfig } from '../character/runtime-config'
import { usePromptOverridesStore } from '../prompts'
import { composeSystemPrompt } from './prompt-recipe'

/** What the card asks, and where the card is. */
export interface CardAsk {
  recipe: Recipe
  /** The session of the part. A preview in Settings has none and asks the selected character. */
  sessionId?: string
  /** The name of the card in its recipe. */
  card: string
  /** The text of the part as it shows now. */
  text: string
  prompt: string
}

/** Special tokens of a model, for example the act tags of a persona, which a card cannot read. */
const SPECIAL_TOKENS = /<\|[^|]*\|>/g

/**
 * Reads the reply of the character for the card. A reply that is JSON, also inside a code fence, becomes the parsed
 * value, so the script reads its fields. Any other reply stays text.
 *
 * @example
 * answerOf('```json\n{ "row": 7, "say": "Your turn" }\n```')
 * // => { row: 7, say: 'Your turn' }
 */
export function answerOf(reply: string): unknown {
  const text = reply.replace(SPECIAL_TOKENS, '').trim()
  try {
    const value = readJsonReply(text)
    // A bare number or word parses as JSON too, but the card asked in words, so it reads words.
    return typeof value === 'object' && value !== null ? value : text
  }
  catch {
    return text
  }
}

/**
 * Asks the character for a card, as the effect `ask` does. The character answers with its persona and the steps of the
 * recipe, without tools, and the conversation does not see the ask. The caller checks the capability `model` first.
 */
export function useCardAsk() {
  const runtimeConfig = useCharacterRuntimeConfig()
  const promptOverrides = usePromptOverridesStore()
  const { generateText } = useTextGeneration()

  async function ask(request: CardAsk, signal?: AbortSignal): Promise<{ value: unknown } | { error: string }> {
    const resolved = request.sessionId
      ? runtimeConfig.resolveForSession(request.sessionId)
      : runtimeConfig.resolveStageCharacter()
    const consciousness = resolved?.consciousness ?? runtimeConfig.resolveAccountDefaults().consciousness
    if (!consciousness.provider || !consciousness.model)
      return { error: 'No chat model is configured.' }
    const steps = request.recipe.instructions.trim()
    const stepsBlock = steps ? promptOverrides.resolve('chat.card-ask.steps', { steps }) : ''
    const system = [
      composeSystemPrompt(resolved?.systemPrompt ?? '', promptOverrides.resolve),
      promptOverrides.resolve('chat.card-ask.system', { recipeName: request.recipe.name, stepsBlock }),
    ].filter(part => part.trim().length > 0).join('\n\n')
    const userText = promptOverrides.resolve('chat.card-ask.user', { card: request.card, text: request.text, prompt: request.prompt })
    try {
      const turns = [
        ...(system.trim().length > 0
          ? [{ id: 'card-ask-instructions', type: 'system' as const, authority: 'system' as const, content: [{ type: 'text' as const, text: system }] }]
          : []),
        ...(userText.trim().length > 0
          ? [{ id: 'card-ask-request', type: 'user' as const, content: [{ type: 'text' as const, text: userText }] }]
          : []),
      ]
      const reply = await generateText({ providerId: consciousness.provider, model: consciousness.model })({ turns }, signal ?? new AbortController().signal)
      return { value: answerOf(reply) }
    }
    catch (error) {
      return { error: errorMessageFrom(error) ?? 'The model did not answer.' }
    }
  }

  return { ask }
}
