import { defineProfileSetting, getProfileSettingValue } from '../storage'
import { PROMPT_DEFINITION_BY_ID, PROMPT_DEFINITIONS } from './catalog'

export type { PromptDefinition, PromptGroup } from './catalog'
export { getPromptDefinition, PROMPT_DEFINITION_BY_ID, PROMPT_DEFINITIONS } from './catalog'

/** Profile setting that stores `{ [promptId]: text }` overrides written by the Prompts settings page. */
export const PROMPT_OVERRIDES_SETTING = defineProfileSetting('prompts', 'overrides', { syncGroup: 'preferences' })

export type PromptOverrides = Record<string, string>
export type PromptVariables = Record<string, string | number | boolean | null | undefined>

/** Reads the current prompt overrides from profile storage (empty before hydration or in tests). */
export function readPromptOverrides(): PromptOverrides {
  try {
    const raw = getProfileSettingValue<PromptOverrides>(PROMPT_OVERRIDES_SETTING)
    return raw && typeof raw === 'object' ? raw : {}
  }
  catch {
    return {}
  }
}

/** Returns the default text of a prompt, or an empty string when the id is unknown. */
export function getDefaultPromptText(id: string): string {
  return PROMPT_DEFINITION_BY_ID.get(id)?.defaultText ?? ''
}

/** Replaces `{{name}}` placeholders with the values given. Unknown placeholders stay as they are. */
export function renderPromptTemplate(template: string, variables: PromptVariables = {}): string {
  return template.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key: string) => {
    const value = variables[key]
    return value === undefined || value === null ? match : String(value)
  })
}

/**
 * Resolves a prompt at an injection site: the owner override when it is non-empty, otherwise the pt-BR default.
 * Accepts precomputed variables so dynamic fragments stay configurable without extra string concatenation.
 */
export function getPromptText(id: string, variables?: PromptVariables, overrides: PromptOverrides = readPromptOverrides()): string {
  const definition = PROMPT_DEFINITION_BY_ID.get(id)
  const override = overrides[id]
  const template = typeof override === 'string' && override.trim().length > 0
    ? override
    : definition?.defaultText ?? ''
  return renderPromptTemplate(template, variables)
}

/** Returns a copy of the defaults for every prompt, used by the settings page and reset action. */
export function getDefaultPromptOverrides(): PromptOverrides {
  return Object.fromEntries(PROMPT_DEFINITIONS.map(definition => [definition.id, definition.defaultText]))
}

/** Returns true when an override differs from its default and is non-empty. */
export function isPromptOverridden(id: string, overrides: PromptOverrides = readPromptOverrides()): boolean {
  const override = overrides[id]
  const definition = PROMPT_DEFINITION_BY_ID.get(id)
  return Boolean(definition && typeof override === 'string' && override.trim().length > 0 && override !== definition.defaultText)
}
