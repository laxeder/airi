<script setup lang="ts">
import type { CatalogDisplayModel, CatalogModelCategory, CatalogModelFormat } from '../../../../libs/display-model-catalog'

import { Button, Progress } from '@proj-airi/ui'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatByteSize } from '../../../../libs/display-model-catalog'
import { useDisplayModelCatalogStore } from '../../../../stores/display-model-catalog'

const emit = defineEmits<{
  installed: [modelId: string]
}>()

const { t } = useI18n()
const catalogStore = useDisplayModelCatalogStore()
const query = ref('')
const category = ref<'all' | CatalogModelCategory>('all')
const format = ref<'all' | CatalogModelFormat>('all')
const selectedTags = ref<string[]>([])

const categories: Array<'all' | CatalogModelCategory> = ['all', 'anime', 'vroid', 'fantasy', 'other']
const formats: Array<'all' | CatalogModelFormat> = ['all', 'vrm', 'live2d-zip']

const availableTags = computed(() => [...new Set(catalogStore.catalog.flatMap(entry => entry.tags))]
  .sort((left, right) => left.localeCompare(right, 'pt-BR')))

const filteredModels = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return catalogStore.catalog.filter((entry) => {
    if (category.value !== 'all' && entry.category !== category.value)
      return false
    if (format.value !== 'all' && entry.format !== format.value)
      return false
    if (selectedTags.value.length > 0 && !selectedTags.value.every(tag => entry.tags.includes(tag)))
      return false
    if (!needle)
      return true
    return [entry.name, entry.description, entry.author, ...entry.tags]
      .join(' ')
      .toLowerCase()
      .includes(needle)
  })
})

const hasActiveFilters = computed(() => (
  query.value.trim() !== ''
  || category.value !== 'all'
  || format.value !== 'all'
  || selectedTags.value.length > 0
))

function toggleTag(tag: string) {
  selectedTags.value = selectedTags.value.includes(tag)
    ? selectedTags.value.filter(item => item !== tag)
    : [...selectedTags.value, tag]
}

function clearFilters() {
  query.value = ''
  category.value = 'all'
  format.value = 'all'
  selectedTags.value = []
}

function formatLabel(entry: CatalogDisplayModel) {
  return entry.format === 'live2d-zip'
    ? t('settings.pages.models.catalog.formats.live2d')
    : t('settings.pages.models.catalog.formats.vrm')
}

async function handleInstall(entry: CatalogDisplayModel) {
  const model = await catalogStore.install(entry)
  if (model)
    emit('installed', model.id)
}

onMounted(() => {
  void catalogStore.loadRemoteCatalog()
})
</script>

<template>
  <div :class="['flex flex-col gap-4']">
    <div :class="['flex flex-col gap-2']">
      <div :class="['relative']">
        <div :class="['i-solar:magnifer-bold-duotone pointer-events-none absolute left-3 top-1/2 text-neutral-400 -translate-y-1/2']" />
        <input
          v-model="query"
          type="search"
          :placeholder="t('settings.pages.models.catalog.search-placeholder')"
          :class="[
            'w-full rounded-lg border-0 outline-none',
            'bg-neutral-100 py-2 pl-9 pr-3 text-sm dark:bg-neutral-900',
            'placeholder:text-neutral-400 dark:placeholder:text-neutral-500',
          ]"
        >
      </div>

      <div :class="['flex flex-wrap items-center gap-1']">
        <span :class="['mr-1 text-xs font-medium text-neutral-500 dark:text-neutral-400']">
          {{ t('settings.pages.models.catalog.category-label') }}
        </span>
        <button
          v-for="item of categories"
          :key="item"
          type="button"
          :class="[
            'rounded-lg px-3 py-1 text-xs transition-colors',
            category === item
              ? 'bg-primary-500/85 text-white dark:bg-primary-400/75'
              : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800',
          ]"
          @click="category = item"
        >
          {{ t(`settings.pages.models.catalog.categories.${item}`) }}
        </button>
      </div>

      <div :class="['flex flex-wrap items-center gap-1']">
        <span :class="['mr-1 text-xs font-medium text-neutral-500 dark:text-neutral-400']">
          {{ t('settings.pages.models.catalog.format-label') }}
        </span>
        <button
          v-for="item of formats"
          :key="item"
          type="button"
          :class="[
            'rounded-lg px-3 py-1 text-xs transition-colors',
            format === item
              ? 'bg-primary-500/85 text-white dark:bg-primary-400/75'
              : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800',
          ]"
          @click="format = item"
        >
          {{ item === 'all' ? t('settings.pages.models.catalog.formats.all') : item === 'vrm' ? t('settings.pages.models.catalog.formats.vrm') : t('settings.pages.models.catalog.formats.live2d') }}
        </button>
      </div>

      <div :class="['flex flex-wrap items-center gap-1']">
        <span :class="['mr-1 text-xs font-medium text-neutral-500 dark:text-neutral-400']">
          {{ t('settings.pages.models.catalog.tags-label') }}
        </span>
        <button
          v-for="tag of availableTags"
          :key="tag"
          type="button"
          :class="[
            'rounded-md px-2 py-0.5 text-[11px] transition-colors',
            selectedTags.includes(tag)
              ? 'bg-primary-500/85 text-white dark:bg-primary-400/75'
              : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800',
          ]"
          @click="toggleTag(tag)"
        >
          {{ tag }}
        </button>
        <button
          v-if="hasActiveFilters"
          type="button"
          :class="['ml-1 text-[11px] text-primary-600 underline hover:text-primary-500 dark:text-primary-300']"
          @click="clearFilters"
        >
          {{ t('settings.pages.models.catalog.clear-filters') }}
        </button>
      </div>

      <div :class="['flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400']">
        <p>{{ t('settings.pages.models.catalog.hint') }}</p>
        <span>{{ t('settings.pages.models.catalog.results', { shown: filteredModels.length, total: catalogStore.catalog.length }) }}</span>
      </div>
      <div v-if="catalogStore.remoteStatus === 'loading'" :class="['text-xs text-neutral-500 dark:text-neutral-400']">
        {{ t('settings.pages.models.catalog.loading-extra') }}
      </div>
      <div v-else-if="catalogStore.remoteStatus === 'error'" :class="['text-xs text-amber-600 dark:text-amber-400']">
        {{ t('settings.pages.models.catalog.remote-error') }}
        <button type="button" :class="['underline']" @click="catalogStore.loadRemoteCatalog(true)">
          {{ t('settings.pages.models.catalog.retry') }}
        </button>
      </div>
    </div>

    <div v-if="filteredModels.length === 0" :class="['py-8 text-center text-sm text-neutral-500 dark:text-neutral-400']">
      {{ t('settings.pages.models.catalog.empty') }}
    </div>

    <div :class="['grid grid-cols-2 w-full gap-3 lg:grid-cols-4 md:grid-cols-3']">
      <article
        v-for="entry of filteredModels"
        :key="entry.id"
        :class="[
          'min-w-0 flex flex-col gap-2 rounded-xl p-2',
          'bg-neutral-50/50 dark:bg-neutral-900/40',
        ]"
      >
        <div :class="['relative aspect-12/16 w-full overflow-hidden rounded-lg bg-neutral-100 dark:bg-neutral-900']">
          <img
            v-if="entry.previewUrl"
            :src="entry.previewUrl"
            :alt="entry.name"
            loading="lazy"
            draggable="false"
            :class="['h-full w-full object-cover']"
          >
          <div v-else :class="['h-full w-full flex items-center justify-center text-neutral-400 dark:text-neutral-600']">
            <div
              :class="[
                entry.format === 'live2d-zip' ? 'i-solar:gallery-wide-bold-duotone' : 'i-solar:user-rounded-bold-duotone',
                'text-5xl opacity-70',
              ]"
            />
          </div>
          <div
            :class="[
              'absolute left-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-medium',
              'bg-neutral-950/55 text-white backdrop-blur-sm',
            ]"
          >
            {{ formatLabel(entry) }}
          </div>
          <div
            v-if="entry.sizeBytes"
            :class="[
              'absolute right-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-medium',
              'bg-neutral-950/55 text-white backdrop-blur-sm',
            ]"
          >
            {{ formatByteSize(entry.sizeBytes) }}
          </div>
        </div>

        <div :class="['min-w-0 flex flex-col gap-1 px-1']">
          <h3 :class="['truncate text-sm font-medium']" :title="entry.name">
            {{ entry.name }}
          </h3>
          <p :class="['line-clamp-2 text-xs text-neutral-500 dark:text-neutral-400']">
            {{ entry.description }}
          </p>
          <div :class="['flex flex-wrap gap-1']">
            <button
              v-for="tag of entry.tags"
              :key="tag"
              type="button"
              :class="[
                'rounded-md px-1.5 py-0.5 text-[10px] transition-colors',
                selectedTags.includes(tag)
                  ? 'bg-primary-500/85 text-white dark:bg-primary-400/75'
                  : 'bg-neutral-200/70 text-neutral-600 hover:bg-neutral-300/70 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700',
              ]"
              @click="toggleTag(tag)"
            >
              {{ tag }}
            </button>
          </div>
          <p :class="['truncate text-[10px] text-neutral-500 dark:text-neutral-400']">
            {{ t('settings.pages.models.catalog.by', { author: entry.author }) }} ·
            <a
              :href="entry.sourceUrl"
              target="_blank"
              rel="noopener noreferrer"
              :class="['underline hover:text-primary-500']"
            >
              {{ t('settings.pages.models.catalog.source') }}
            </a>
          </p>
        </div>

        <div :class="['mt-auto flex flex-col gap-1 px-1']">
          <Button
            v-if="catalogStore.isInstalled(entry.id)"
            :disabled="true"
            :class="['w-full']"
            icon="i-solar:check-circle-bold"
          >
            {{ t('settings.pages.models.catalog.installed') }}
          </Button>
          <div v-else-if="catalogStore.isInstalling(entry.id)" :class="['flex flex-col gap-1']">
            <div :class="['flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400']">
              <span>{{ t('settings.pages.models.catalog.installing', { percent: catalogStore.progress[entry.id] ?? 0 }) }}</span>
              <button
                type="button"
                :class="['text-xs underline hover:text-red-500']"
                @click="catalogStore.cancelInstall(entry.id)"
              >
                {{ t('settings.pages.models.catalog.cancel') }}
              </button>
            </div>
            <Progress :progress="catalogStore.progress[entry.id] ?? 0" size-class="h-2" />
          </div>
          <template v-else>
            <Button
              :class="['w-full']"
              icon="i-solar:download-minimalistic-bold-duotone"
              @click="handleInstall(entry)"
            >
              {{ t('settings.pages.models.catalog.install') }}
            </Button>
            <p
              v-if="catalogStore.errors[entry.id]"
              :class="['break-words text-[11px] text-red-500']"
            >
              {{ t('settings.pages.models.catalog.error', { error: catalogStore.errors[entry.id] }) }}
            </p>
          </template>
        </div>
      </article>
    </div>
  </div>
</template>
