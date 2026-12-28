<script setup lang="ts">
import type { PromptDefinition, PromptGroup } from '@proj-airi/stage-shared/prompts'

import { usePromptOverridesStore } from '@proj-airi/stage-ui/stores/prompts'
import { computed, ref, watch } from 'vue'

const prompts = usePromptOverridesStore()

const search = ref('')
const selectedId = ref(prompts.definitions[0]?.id ?? '')
const draft = ref('')
const savedNotice = ref('')
const confirmingResetAll = ref(false)

const groupLabels: Record<PromptGroup, string> = {
  chat: 'Chat e runtime',
  character: 'Personagem e cartas',
  tools: 'Ferramentas e receitas',
  agents: 'Agentes internos',
  vision: 'Visão e direção de arte',
  context: 'Contextos dinâmicos',
  integrations: 'Integrações',
}

const filtered = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query)
    return prompts.definitions
  return prompts.definitions.filter(definition =>
    definition.title.toLowerCase().includes(query)
    || definition.id.toLowerCase().includes(query)
    || definition.description.toLowerCase().includes(query)
    || definition.defaultText.toLowerCase().includes(query),
  )
})

const grouped = computed(() => {
  const groups: Array<{ group: PromptGroup, title: string, items: PromptDefinition[] }> = []
  for (const [group, title] of Object.entries(groupLabels) as Array<[PromptGroup, string]>) {
    const items = filtered.value.filter(definition => definition.group === group)
    if (items.length > 0)
      groups.push({ group, title, items })
  }
  return groups
})

const selected = computed(() => prompts.definitions.find(definition => definition.id === selectedId.value))
const hasOverride = computed(() => Boolean(selected.value && prompts.overriddenIds.has(selected.value.id)))
const promptDisabled = computed(() => Boolean(selected.value && prompts.isDisabled(selected.value.id)))
const isDirty = computed(() => {
  if (!selected.value)
    return false
  const current = prompts.getOverride(selected.value.id) ?? selected.value.defaultText
  return draft.value !== current
})
const placeholders = computed(() => {
  const text = selected.value?.defaultText ?? ''
  return [...new Set([...text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)].map(match => match[1]))]
})

function formatPlaceholder(name: string) {
  return `{{${name}}}`
}

function loadDraft() {
  if (!selected.value)
    return
  draft.value = prompts.getOverride(selected.value.id) ?? selected.value.defaultText
}

watch(selectedId, () => {
  savedNotice.value = ''
  loadDraft()
}, { immediate: true })
watch(() => prompts.overrides, () => {
  if (!isDirty.value)
    loadDraft()
}, { deep: true })

function save() {
  if (!selected.value)
    return
  prompts.setOverride(selected.value.id, draft.value)
  loadDraft()
  savedNotice.value = promptDisabled.value
    ? 'Prompt salvo vazio: essa injeção será ignorada nas próximas requisições.'
    : 'Prompt salvo. As próximas requisições já usam o novo texto.'
}

function restoreOne() {
  if (!selected.value)
    return
  prompts.resetOverride(selected.value.id)
  loadDraft()
  savedNotice.value = 'Padrão em português restaurado.'
}

function restoreAll() {
  if (!confirmingResetAll.value) {
    confirmingResetAll.value = true
    return
  }
  confirmingResetAll.value = false
  prompts.resetAll()
  loadDraft()
  savedNotice.value = 'Todos os prompts foram restaurados para o padrão em português.'
}
</script>

<template>
  <div class="flex flex-col gap-4 pb-12 font-normal">
    <p class="text-sm text-neutral-600 dark:text-neutral-300">
      Edite qualquer prompt injetado no modelo. Os textos padrão estão em português do Brasil e as variáveis
      <code class="rounded bg-neutral-200 px-1 dark:bg-neutral-700">&#123;&#123;nome&#125;&#125;</code>
      são preenchidas em tempo de execução. Salve um prompt vazio para desativar completamente essa injeção; use
      <strong>Restaurar padrão</strong> para voltar ao texto padrão em português.
    </p>

    <div class="flex flex-wrap items-center gap-2">
      <input
        v-model="search"
        type="search"
        placeholder="Buscar prompt por título, id, descrição ou texto..."
        class="min-w-60 flex-1 border border-neutral-300 rounded-lg bg-white px-3 py-2 text-sm outline-none dark:border-neutral-600 focus:border-primary-500 dark:bg-neutral-800"
      >
      <button
        type="button"
        class="border border-red-300 rounded-lg px-3 py-2 text-sm text-red-700 dark:border-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-900/30"
        @click="restoreAll"
      >
        {{ confirmingResetAll ? 'Confirmar restauração de todos' : 'Restaurar todos' }}
      </button>
    </div>

    <div class="grid min-h-0 gap-4 lg:grid-cols-[320px_1fr]">
      <aside class="max-h-[70vh] flex flex-col overflow-y-auto border border-neutral-200 rounded-xl p-2 dark:border-neutral-700">
        <div v-for="group in grouped" :key="group.group" class="mb-3 flex flex-col gap-1">
          <p class="px-2 pt-1 text-xs text-neutral-500 font-semibold tracking-wide uppercase">
            {{ group.title }}
          </p>
          <button
            v-for="definition in group.items"
            :key="definition.id"
            type="button"
            class="flex flex-col rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-700/60"
            :class="selectedId === definition.id ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/40 dark:text-primary-200' : ''"
            @click="selectedId = definition.id"
          >
            <span class="flex items-center gap-1.5">
              <span class="truncate">{{ definition.title }}</span>
              <span
                v-if="prompts.overriddenIds.has(definition.id)"
                class="size-1.5 shrink-0 rounded-full"
                :class="prompts.isDisabled(definition.id) ? 'bg-red-500' : 'bg-amber-500'"
                :title="prompts.isDisabled(definition.id) ? 'Desativado' : 'Alterado'"
              />
            </span>
            <span class="truncate text-xs text-neutral-500">{{ definition.id }}</span>
          </button>
        </div>
        <p v-if="grouped.length === 0" class="p-2 text-sm text-neutral-500">
          Nenhum prompt encontrado.
        </p>
      </aside>

      <section v-if="selected" class="min-h-0 flex flex-col gap-3 border border-neutral-200 rounded-xl p-3 dark:border-neutral-700">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-base font-semibold">
              {{ selected.title }}
            </h2>
            <p class="text-xs text-neutral-500">
              {{ selected.id }}
            </p>
            <p class="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
              {{ selected.description }}
            </p>
          </div>
          <span
            v-if="hasOverride"
            class="shrink-0 rounded-full px-2 py-0.5 text-xs"
            :class="promptDisabled
              ? 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'"
          >
            {{ promptDisabled ? 'Desativado — não será injetado' : 'Alterado' }}
          </span>
        </div>

        <div v-if="placeholders.length > 0" class="flex flex-wrap items-center gap-1 text-xs text-neutral-500">
          <span>Variáveis disponíveis:</span>
          <code v-for="name in placeholders" :key="name" class="rounded bg-neutral-200 px-1 dark:bg-neutral-700">{{ formatPlaceholder(name) }}</code>
        </div>

        <textarea
          v-model="draft"
          spellcheck="false"
          class="min-h-[45vh] flex-1 resize-y border border-neutral-300 rounded-lg bg-white p-3 text-sm leading-relaxed font-mono outline-none dark:border-neutral-600 focus:border-primary-500 dark:bg-neutral-800"
        />

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="rounded-lg bg-primary-500 px-4 py-2 text-sm text-white font-medium hover:bg-primary-600 disabled:opacity-50"
            :disabled="!isDirty"
            @click="save"
          >
            Salvar prompt
          </button>
          <button
            type="button"
            class="border border-neutral-300 rounded-lg px-4 py-2 text-sm dark:border-neutral-600 hover:bg-neutral-100 disabled:opacity-50 dark:hover:bg-neutral-700/60"
            :disabled="!hasOverride && !isDirty"
            @click="restoreOne"
          >
            Restaurar padrão
          </button>
          <span v-if="savedNotice" class="text-sm text-emerald-700 dark:text-emerald-400">{{ savedNotice }}</span>
        </div>
      </section>
    </div>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  title: Prompts
  subtitle: Configurações
  description: Veja e edite todos os prompts injetados no modelo, com padrões em português do Brasil.
  icon: i-solar:document-text-bold-duotone
  settingsEntry: true
  order: 8
  stageTransition:
    name: slide
</route>
