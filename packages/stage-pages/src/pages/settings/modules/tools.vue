<script setup lang="ts">
import type { ToolCatalogGroup } from '@proj-airi/stage-ui/libs/tool-catalog'

import { KNOWN_TOOLS, TOOL_GROUP_KEYS } from '@proj-airi/stage-ui/libs/tool-catalog'
import { useLlmToolsStore } from '@proj-airi/stage-ui/stores/ai/chat-llm/tools'
import { useMcpCatalogStore } from '@proj-airi/stage-ui/stores/mcp-catalog'
import { useAiriCardStore } from '@proj-airi/stage-ui/stores/modules/airi-card'
import { useToolPreferencesStore } from '@proj-airi/stage-ui/stores/tool-preferences'
import { TOOL_ICONS, toolIconOf } from '@proj-airi/stage-ui/tools/icons'
import { Button, Checkbox, GhostButton, SettingsCard } from '@proj-airi/ui'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

interface ToolRow {
  name: string
  group: ToolCatalogGroup
  title: string
  description: string
  icon: string
}

const { t } = useI18n()
const prefs = useToolPreferencesStore()
const llmTools = useLlmToolsStore()
const mcpCatalog = useMcpCatalogStore()
const cards = useAiriCardStore()

const search = ref('')
const selectedCharacterId = ref(cards.activeCardId || '')

const characters = computed(() => [...cards.cards.entries()]
  .map(([id, card]) => ({ id, name: card.name || id }))
  .sort((left, right) => left.name.localeCompare(right.name)))

watch(characters, (list) => {
  if (!list.some(character => character.id === selectedCharacterId.value))
    selectedCharacterId.value = list.some(character => character.id === cards.activeCardId) ? cards.activeCardId : (list[0]?.id ?? '')
}, { immediate: true })

const rows = computed<ToolRow[]>(() => {
  const known = new Map(KNOWN_TOOLS.map(definition => [definition.name, definition]))
  const merged = new Map<string, ToolRow>()

  for (const definition of KNOWN_TOOLS) {
    merged.set(definition.name, {
      name: definition.name,
      group: definition.group,
      title: t(definition.titleKey),
      description: t(definition.descriptionKey),
      icon: toolIconOf(definition.name, undefined),
    })
  }

  for (const tool of llmTools.tools) {
    const knownDefinition = known.get(tool.name)
    const group: ToolCatalogGroup = tool.id.startsWith('mcp:')
      ? 'mcp'
      : knownDefinition?.group ?? 'registered'
    merged.set(tool.name, {
      name: tool.name,
      group,
      title: knownDefinition ? t(knownDefinition.titleKey) : tool.name,
      description: knownDefinition ? t(knownDefinition.descriptionKey) : (tool.description ?? ''),
      icon: tool.id.startsWith('mcp:') ? TOOL_ICONS.mcp : toolIconOf(tool.name, tool.icon),
    })
  }

  for (const descriptor of mcpCatalog.descriptors) {
    if (descriptor.exposure === 'direct' || descriptor.exposure === 'disabled')
      continue
    if (merged.has(descriptor.name))
      continue
    merged.set(descriptor.name, {
      name: descriptor.name,
      group: 'mcp',
      title: `${descriptor.serverName} · ${descriptor.toolName}`,
      description: descriptor.description ?? '',
      icon: TOOL_ICONS.mcp,
    })
  }

  const needle = search.value.trim().toLocaleLowerCase()
  return [...merged.values()]
    .filter(row => !needle || `${row.name} ${row.title} ${row.description}`.toLocaleLowerCase().includes(needle))
    .sort((left, right) => TOOL_GROUP_KEYS.indexOf(left.group) - TOOL_GROUP_KEYS.indexOf(right.group) || left.title.localeCompare(right.title))
})

const groupLabels = computed<Record<ToolCatalogGroup, string>>(() => ({
  memory: t('settings.pages.modules.tools.groups.memory'),
  recipes: t('settings.pages.modules.tools.groups.recipes'),
  cards: t('settings.pages.modules.tools.groups.cards'),
  voice: t('settings.pages.modules.tools.groups.voice'),
  web: t('settings.pages.modules.tools.groups.web'),
  spark: t('settings.pages.modules.tools.groups.spark'),
  mcp: t('settings.pages.modules.tools.groups.mcp'),
  registered: t('settings.pages.modules.tools.groups.registered'),
}))

const groupedRows = computed(() => TOOL_GROUP_KEYS
  .map(group => ({ group, rows: rows.value.filter(row => row.group === group) }))
  .filter(group => group.rows.length > 0))

const globalEnabledCount = computed(() => rows.value.filter(row => prefs.isGloballyEnabled(row.name)).length)
const selectedCharacter = computed(() => characters.value.find(character => character.id === selectedCharacterId.value))
const characterEnabledCount = computed(() => selectedCharacterId.value
  ? rows.value.filter(row => prefs.isEnabled(row.name, selectedCharacterId.value)).length
  : 0)

function setGlobal(row: ToolRow, enabled: boolean) {
  prefs.setGlobalEnabled(row.name, enabled)
}

function setCharacter(row: ToolRow, enabled: boolean) {
  if (!selectedCharacterId.value)
    return
  const followsGlobal = enabled === prefs.isGloballyEnabled(row.name)
  void prefs.setCharacterEnabled(selectedCharacterId.value, row.name, followsGlobal ? undefined : enabled)
}

function clearCharacter() {
  if (selectedCharacterId.value)
    void prefs.clearCharacterOverrides(selectedCharacterId.value)
}

function setAllGlobal(enabled: boolean) {
  for (const row of rows.value)
    prefs.setGlobalEnabled(row.name, enabled)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-sm text-neutral-500 dark:text-neutral-400">
      {{ t('settings.pages.modules.tools.page-description') }}
    </p>

    <input
      v-model="search"
      type="search"
      :placeholder="t('settings.pages.modules.tools.search-placeholder')"
      :class="[
        'w-full rounded-lg border-2 border-solid border-primary-100 bg-white px-3 py-2 text-sm outline-none',
        'focus:border-primary-300 dark:border-primary-900/60 dark:bg-neutral-950 dark:focus:border-primary-400/50',
      ]"
    >

    <SettingsCard>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex flex-col gap-1">
          <h3 class="text-sm font-semibold">
            {{ t('settings.pages.modules.tools.global.title') }}
          </h3>
          <p class="text-xs text-neutral-500 dark:text-neutral-400">
            {{ t('settings.pages.modules.tools.global.description') }}
          </p>
          <p class="text-xs text-neutral-500 dark:text-neutral-400">
            {{ t('settings.pages.modules.tools.counts.enabled', { enabled: globalEnabledCount, total: rows.length }) }}
          </p>
        </div>
        <div class="flex gap-2">
          <GhostButton size="sm" :label="t('settings.pages.modules.tools.global.enable-all')" @click="setAllGlobal(true)" />
          <GhostButton size="sm" :label="t('settings.pages.modules.tools.global.disable-all')" @click="setAllGlobal(false)" />
        </div>
      </div>

      <div v-if="!rows.length" class="rounded-lg bg-white px-3 py-2 text-xs text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
        {{ t('settings.pages.modules.tools.empty') }}
      </div>

      <div v-for="group in groupedRows" :key="`global-${group.group}`" class="flex flex-col gap-1">
        <h4 class="px-1 text-xs text-neutral-500 font-semibold uppercase dark:text-neutral-400">
          {{ groupLabels[group.group] }}
        </h4>
        <div
          v-for="row in group.rows"
          :key="`global-${row.name}`"
          :class="['flex items-start gap-3 rounded-lg px-3 py-2', 'bg-white dark:bg-white/5']"
        >
          <span :class="[row.icon, 'mt-0.5 size-4 shrink-0 text-primary-500 dark:text-primary-300']" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <div class="text-sm font-medium">
              {{ row.title }}
            </div>
            <div class="break-all text-[11px] text-neutral-500 font-mono dark:text-neutral-400">
              {{ row.name }}
            </div>
            <div v-if="row.description" class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {{ row.description }}
            </div>
          </div>
          <Checkbox
            :model-value="prefs.isGloballyEnabled(row.name)"
            :aria-label="row.title"
            @update:model-value="setGlobal(row, $event)"
          />
        </div>
      </div>
    </SettingsCard>

    <SettingsCard>
      <div class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold">
          {{ t('settings.pages.modules.tools.character.title') }}
        </h3>
        <p class="text-xs text-neutral-500 dark:text-neutral-400">
          {{ t('settings.pages.modules.tools.character.description') }}
        </p>
      </div>

      <div v-if="characters.length" class="flex flex-wrap items-center gap-2">
        <label class="text-xs text-neutral-600 font-medium dark:text-neutral-300" for="tools-character-select">
          {{ t('settings.pages.modules.tools.character.select-label') }}
        </label>
        <select
          id="tools-character-select"
          v-model="selectedCharacterId"
          :class="[
            'rounded-lg border-2 border-solid border-primary-100 bg-white px-3 py-1.5 text-sm outline-none',
            'dark:border-primary-900/60 dark:bg-neutral-950',
          ]"
        >
          <option v-for="character in characters" :key="character.id" :value="character.id">
            {{ character.name }}
          </option>
        </select>
        <GhostButton
          v-if="selectedCharacter"
          size="sm"
          :label="t('settings.pages.modules.tools.character.clear')"
          @click="clearCharacter"
        />
      </div>

      <div v-if="selectedCharacterId" class="flex flex-col gap-1">
        <p class="text-xs text-neutral-500 dark:text-neutral-400">
          {{ t('settings.pages.modules.tools.counts.enabled', { enabled: characterEnabledCount, total: rows.length }) }}
        </p>
        <div
          v-for="row in rows"
          :key="`character-${row.name}`"
          :class="['flex items-start gap-3 rounded-lg px-3 py-2', 'bg-white dark:bg-white/5']"
        >
          <span :class="[row.icon, 'mt-0.5 size-4 shrink-0 text-primary-500 dark:text-primary-300']" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2 text-sm font-medium">
              <span>{{ row.title }}</span>
              <span
                v-if="prefs.characterOverride(selectedCharacterId, row.name) !== undefined"
                class="rounded-full bg-primary-500/15 px-2 py-0.5 text-[10px] text-primary-700 font-medium dark:text-primary-300"
              >
                {{ t('settings.pages.modules.tools.character.custom') }}
              </span>
            </div>
            <div class="break-all text-[11px] text-neutral-500 font-mono dark:text-neutral-400">
              {{ row.name }}
            </div>
          </div>
          <div class="flex items-center gap-2">
            <Button
              v-if="prefs.characterOverride(selectedCharacterId, row.name) !== undefined"
              size="sm"
              :label="t('settings.pages.modules.tools.character.use-global')"
              @click="prefs.setCharacterEnabled(selectedCharacterId, row.name, undefined)"
            />
            <Checkbox
              :model-value="prefs.isEnabled(row.name, selectedCharacterId)"
              :aria-label="row.title"
              @update:model-value="setCharacter(row, $event)"
            />
          </div>
        </div>
      </div>
    </SettingsCard>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  titleKey: settings.pages.modules.tools.title
  subtitleKey: settings.title
  descriptionKey: settings.pages.modules.tools.description
  settingsEntry: true
  stageTransition:
    name: slide
</route>
