/**
 * Tools created per request by the chat runtime, besides the tools registered
 * in the LLM tool store (MCP, plugins, built-in widgets, Home Assistant).
 *
 * The settings page lists these names with human copy, and the resolver filters
 * them by the same model-facing name.
 */
export type ToolCatalogGroup = 'memory' | 'recipes' | 'cards' | 'voice' | 'web' | 'spark' | 'mcp' | 'registered'

export interface KnownToolDefinition {
  name: string
  group: ToolCatalogGroup
  titleKey: string
  descriptionKey: string
}

const PREFIX = 'settings.pages.modules.tools.items'

function known(name: string, group: ToolCatalogGroup, key: string): KnownToolDefinition {
  return {
    name,
    group,
    titleKey: `${PREFIX}.${key}.title`,
    descriptionKey: `${PREFIX}.${key}.description`,
  }
}

export const KNOWN_TOOLS: readonly KnownToolDefinition[] = [
  known('builtIn_readMemory', 'memory', 'read-memory'),
  known('builtIn_writeMemory', 'memory', 'write-memory'),
  known('builtIn_forgetMemory', 'memory', 'forget-memory'),
  known('builtIn_shareMemory', 'memory', 'share-memory'),
  known('builtIn_changeGeneralMemory', 'memory', 'change-general-memory'),
  known('builtIn_useRecipe', 'recipes', 'use-recipe'),
  known('builtIn_proposeRecipe', 'recipes', 'propose-recipe'),
  known('builtIn_readRecipe', 'recipes', 'read-recipe'),
  known('builtIn_judge', 'recipes', 'judge-recipe'),
  known('builtIn_showPart', 'recipes', 'show-part'),
  known('builtIn_cardEvent', 'recipes', 'card-event'),
  known('builtIn_listTimers', 'recipes', 'list-timers'),
  known('builtIn_stopTimer', 'recipes', 'stop-timer'),
  known('builtIn_drawCard', 'cards', 'draw-card'),
  known('builtIn_askQuestions', 'cards', 'ask-questions'),
  known('builtIn_searchIcons', 'cards', 'search-icons'),
  known('configure_wake_words', 'voice', 'wake-words'),
  known('web_search', 'web', 'web-search'),
  known('builtIn_emitSparkCommand', 'spark', 'emit-spark-command'),
  known('builtIn_sparkCommand', 'spark', 'spark-command'),
  known('builtIn_sparkNoResponse', 'spark', 'spark-no-response'),
  known('builtIn_mcpListTools', 'mcp', 'mcp-list-tools'),
  known('builtIn_mcpCallTool', 'mcp', 'mcp-call-tool'),
]

export const TOOL_GROUP_KEYS: readonly ToolCatalogGroup[] = [
  'memory',
  'recipes',
  'cards',
  'voice',
  'web',
  'spark',
  'mcp',
  'registered',
]
