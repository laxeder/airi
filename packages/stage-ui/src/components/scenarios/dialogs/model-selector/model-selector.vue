<script setup lang="ts">
import type { DisplayModel } from '../../../../stores/display-models'

import { Button } from '@proj-airi/ui'
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import ModelCatalog from '../../settings/model-library/model-catalog.vue'
import ModelCard from './model-card.vue'
import ModelImportMenu from './model-import-menu.vue'

import { useDisplayModelsStore } from '../../../../stores/display-models'
import { useListedDisplayModels } from './use-listed-display-models'

const props = defineProps<{
  selectedModel?: DisplayModel
}>()
const emits = defineEmits<{
  (e: 'close', value: void): void
  (e: 'pick', value: DisplayModel | undefined): void
}>()

const displayModelStore = useDisplayModelsStore()
const { listedModels, loading } = useListedDisplayModels()
const { t } = useI18n()

const view = ref<'installed' | 'catalog'>('installed')
const highlightDisplayModelCard = ref<string | undefined>(props.selectedModel?.id)

watch(() => props.selectedModel?.id, (modelId) => {
  highlightDisplayModelCard.value = modelId
}, { immediate: true })

async function pickById(id: string | undefined) {
  if (!id)
    return emits('pick', undefined)

  try {
    // A cloud-only model downloads here. The dialog stays open on failure and shows the error.
    emits('pick', await displayModelStore.ensureDisplayModelAvailable(id))
    emits('close', undefined)
  }
  catch (error) {
    console.error('[model-selector] failed to download the selected model:', error)
  }
}

function handlePick(m: { id: string }) {
  highlightDisplayModelCard.value = m.id
  return pickById(m.id)
}

function handleMobilePick() {
  return pickById(highlightDisplayModelCard.value)
}

function handleCatalogInstalled(modelId: string) {
  highlightDisplayModelCard.value = modelId
  view.value = 'installed'
}
</script>

<template>
  <div
    :class="[
      'h-full',
      'flex flex-col gap-4',
      'pt-4',
      'sm:gap-6 sm:pt-0',
    ]"
  >
    <div class="flex items-center gap-2">
      <div class="w-full flex-1 text-xl">
        {{ t('settings.model-select.select-model.title') }}
      </div>
      <div v-if="view === 'installed'">
        <!-- The import marks the new model, so the user can pick it at once. -->
        <ModelImportMenu @imported="id => highlightDisplayModelCard = id" />
      </div>
    </div>
    <div :class="['flex gap-1 self-start rounded-lg bg-neutral-100 p-1 dark:bg-neutral-900']">
      <button
        type="button"
        :class="[
          'rounded-md px-3 py-1.5 text-sm transition-colors',
          view === 'installed'
            ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-white'
            : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white',
        ]"
        @click="view = 'installed'"
      >
        {{ t('settings.pages.models.library.tabs.installed') }}
      </button>
      <button
        type="button"
        :class="[
          'rounded-md px-3 py-1.5 text-sm transition-colors',
          view === 'catalog'
            ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-800 dark:text-white'
            : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white',
        ]"
        @click="view = 'catalog'"
      >
        {{ t('settings.pages.models.library.tabs.catalog') }}
      </button>
    </div>
    <template v-if="view === 'installed'">
      <div v-if="loading">
        {{ t('settings.model-select.select-model.loading') }}
      </div>
      <div
        :class="[
          'h-full w-full',
          'flex-1',
          'overflow-x-auto overflow-y-hidden',
          'md:flex-none',
          'sm:overflow-x-hidden sm:overflow-y-scroll',
        ]"
      >
        <div
          :class="[
            'w-full',
            'flex gap-2',
            'md:grid md:grid-cols-1',
            'lg:grid-cols-2 lg:max-h-80dvh',
          ]"
        >
          <ModelCard
            v-for="(model) of listedModels"
            :key="model.id"
            :model="model"
            :highlighted="highlightDisplayModelCard === model.id"
            :class="[
              'block',
              'h-full w-full',
              'md:flex md:flex-row',
            ]"
            @click="() => highlightDisplayModelCard = model.id"
          >
            <Button class="hidden md:block" @click="handlePick(model)">
              {{ t('settings.model-select.select-model.select') }}
            </Button>
          </ModelCard>
        </div>
      </div>
      <Button class="block md:hidden" @click="handleMobilePick()">
        {{ t('settings.model-select.select-model.confirm') }}
      </Button>
    </template>
    <div v-else :class="['max-h-80dvh overflow-y-auto pr-1']">
      <ModelCatalog @installed="handleCatalogInstalled" />
    </div>
  </div>
</template>
