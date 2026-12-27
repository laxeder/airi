import { getDefaultPromptText } from '@proj-airi/stage-shared/prompts'

/** Defaults kept as constants for callers and tests; new cards read the live override through the prompt store. */
export const DEFAULT_ARTISTRY_WIDGET_SPAWNING_PROMPT = getDefaultPromptText('character.default-artistry-widget-spawning')
export const DEFAULT_IMAGE_JOURNAL_PROMPT = getDefaultPromptText('character.default-image-journal')
