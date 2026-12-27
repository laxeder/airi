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

function hasOwnOverride(id: string, overrides: PromptOverrides) {
  return Object.hasOwn(overrides, id) && typeof overrides[id] === 'string'
}

/** Returns true when an explicit override exists, including an empty one that disables the prompt. */
export function hasPromptOverride(id: string, overrides: PromptOverrides = readPromptOverrides()): boolean {
  return hasOwnOverride(id, overrides)
}

/** Returns true when the owner saved an empty override, meaning the prompt must not be injected. */
export function isPromptDisabled(id: string, overrides: PromptOverrides = readPromptOverrides()): boolean {
  return hasOwnOverride(id, overrides) && overrides[id].trim().length === 0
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
 * Resolves a prompt at an injection site.
 *
 * An explicit override is authoritative even when empty: an empty (or whitespace-only) override
 * means the owner disabled this injection, so an empty string is returned and callers must skip it.
 * A missing override falls back to the pt-BR default.
 */
export function getPromptText(id: string, variables?: PromptVariables, overrides: PromptOverrides = readPromptOverrides()): string {
  const definition = PROMPT_DEFINITION_BY_ID.get(id)
  const template = hasOwnOverride(id, overrides)
    ? overrides[id]
    : definition?.defaultText ?? ''
  if (template.trim().length === 0)
    return ''
  const rendered = renderPromptTemplate(template, variables)
  return rendered.trim().length > 0 ? rendered : ''
}

/** Returns a copy of the defaults for every prompt, used by the settings page and reset action. */
export function getDefaultPromptOverrides(): PromptOverrides {
  return Object.fromEntries(PROMPT_DEFINITIONS.map(definition => [definition.id, definition.defaultText]))
}

/** Returns true when an explicit override differs from its default, including an empty disabling override. */
export function isPromptOverridden(id: string, overrides: PromptOverrides = readPromptOverrides()): boolean {
  const definition = PROMPT_DEFINITION_BY_ID.get(id)
  return Boolean(definition && hasOwnOverride(id, overrides) && overrides[id] !== definition.defaultText)
}
