<script setup lang="ts">
import type { WhatsAppChat } from '@proj-airi/stage-ui/libs/whatsapp/types'

import { errorMessageFrom } from '@moeru/std'
import { RadioCardManySelect, RadioCardSimple, ScrollRow } from '@proj-airi/stage-ui/components'
import { useAiriCardStore } from '@proj-airi/stage-ui/stores/modules/airi-card'
import { useWhatsAppStore } from '@proj-airi/stage-ui/stores/modules/whatsapp'
import { useProviderConfigStore } from '@proj-airi/stage-ui/stores/providers/config'
import { useProviderStore } from '@proj-airi/stage-ui/stores/providers/provider'
import { Alert, FieldCheckbox, FieldTextArea, GhostButton, SettingsCard } from '@proj-airi/ui'
import { format, parseISO } from 'date-fns'
import { storeToRefs } from 'pinia'
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { moduleModelSearchKey, moduleProviderSearchKey } from './module-model-search'

const { t, locale } = useI18n()
const store = useWhatsAppStore()
const providerStore = useProviderConfigStore()
const providersStore = useProviderStore()
const airiCardStore = useAiriCardStore()

const {
  enabled,
  prompt,
  events,
  processing,
  activeProvider,
  activeModel,
  customModelName,
  modelSearchQuery,
  supportsModelListing,
  providerModels,
  isLoadingActiveProviderModels,
  activeProviderModelError,
  whatsappBridge,
  chatsForSelection,
  isLoadingChats,
  chatsError,
  selectedChats,
} = storeToRefs(store)
const { configuredProviders } = storeToRefs(providerStore)
const { moduleChatProvidersMetadata } = storeToRefs(providersStore)

interface WhatsAppBridgeStatus {
  ok: boolean
  service?: string
  connected: boolean
  loggedIn: boolean
  pushName?: string
  qr?: string
  error?: string
  webhooks?: number
}

const bridgeStatus = ref<WhatsAppBridgeStatus | null>(null)
const bridgeRequestError = ref('')
const confirmingLogout = ref(false)
const chatSearch = ref('')
const chatType = ref<'all' | 'individual' | 'group'>('all')
let bridgeTimer: ReturnType<typeof setInterval> | undefined
let chatsLoadedForLogin = false

watch(activeProvider, async (provider) => {
  if (provider)
    await store.loadModelsForProvider(provider)
}, { immediate: true })

function selectModel(modelId: string) {
  activeModel.value = modelId
}

function updateCustomModelName(value: string) {
  customModelName.value = value
}

async function handleDeleteProvider(providerId: string) {
  await airiCardStore.clearProviderSelections(providerId)
  await providersStore.deleteProvider(providerId)
}

function chatLabel(chat: WhatsAppChat) {
  const name = chat.name?.trim()
  if (name)
    return name
  return chat.isGroup
    ? t('settings.pages.modules.whatsapp.chat-unnamed-group')
    : t('settings.pages.modules.whatsapp.chat-unnamed-individual')
}

const filteredChats = computed(() => {
  const query = chatSearch.value.trim().toLocaleLowerCase(locale.value)
  return [...chatsForSelection.value]
    .filter((chat) => {
      if (chatType.value === 'group' && !chat.isGroup)
        return false
      if (chatType.value === 'individual' && chat.isGroup)
        return false
      if (!query)
        return true
      return chatLabel(chat).toLocaleLowerCase(locale.value).includes(query)
    })
    .sort((a, b) => Number(b.isGroup) - Number(a.isGroup) || chatLabel(a).localeCompare(chatLabel(b), locale.value))
})

const selectedCount = computed(() => selectedChats.value?.length ?? 0)

function toggleChat(chat: WhatsAppChat, selected: boolean) {
  store.setChatSelected(chat, selected)
}

async function refreshBridgeStatus() {
  if (!whatsappBridge.value.available) {
    bridgeStatus.value = null
    return
  }
  try {
    const response = await fetch(`${whatsappBridge.value.url.replace(/\/+$/, '')}/status`, { cache: 'no-store' })
    if (!response.ok)
      throw new Error(`HTTP ${response.status}`)
    bridgeStatus.value = await response.json() as WhatsAppBridgeStatus
    bridgeRequestError.value = ''
    if (bridgeStatus.value.loggedIn && !chatsLoadedForLogin) {
      chatsLoadedForLogin = true
      void store.refreshChats()
    }
    else if (!bridgeStatus.value.loggedIn) {
      chatsLoadedForLogin = false
    }
  }
  catch (error) {
    bridgeStatus.value = null
    bridgeRequestError.value = errorMessageFrom(error) ?? 'Ponte indisponível'
  }
}

async function disconnectWhatsApp() {
  if (!confirmingLogout.value) {
    confirmingLogout.value = true
    return
  }
  confirmingLogout.value = false
  try {
    await fetch(`${whatsappBridge.value.url.replace(/\/+$/, '')}/logout`, { method: 'POST' })
    chatsLoadedForLogin = false
    await refreshBridgeStatus()
  }
  catch (error) {
    bridgeRequestError.value = errorMessageFrom(error) ?? 'Falha ao desconectar'
  }
}

watch(
  () => [whatsappBridge.value.url, whatsappBridge.value.available] as const,
  ([, available]) => {
    if (bridgeTimer) {
      clearInterval(bridgeTimer)
      bridgeTimer = undefined
    }
    if (!available) {
      bridgeStatus.value = null
      return
    }
    void refreshBridgeStatus()
    bridgeTimer = setInterval(() => void refreshBridgeStatus(), 2500)
  },
  { immediate: true },
)

onUnmounted(() => {
  if (bridgeTimer)
    clearInterval(bridgeTimer)
})

function formatTime(value?: string) {
  if (!value)
    return ''
  try {
    return format(parseISO(value), 'dd/MM/yyyy HH:mm')
  }
  catch {
    return value
  }
}

function statusLabel(status: string) {
  if (status === 'answered')
    return t('settings.pages.modules.whatsapp.status-answered')
  if (status === 'ignored')
    return t('settings.pages.modules.whatsapp.status-ignored')
  return t('settings.pages.modules.whatsapp.status-error')
}

const recentEvents = computed(() => events.value.slice(0, 30))
</script>

<template>
  <div class="flex flex-col gap-4 pb-12 font-normal">
    <p class="text-sm text-neutral-500 dark:text-neutral-400">
      {{ t('settings.pages.modules.whatsapp.description') }}
    </p>

    <SettingsCard>
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex flex-col gap-1">
            <h3 class="flex items-center gap-2 text-sm font-semibold">
              <span class="i-simple-icons:whatsapp size-5 text-emerald-500" aria-hidden="true" />
              {{ t('settings.pages.modules.whatsapp.connection-title') }}
            </h3>
            <p class="text-xs text-neutral-500 dark:text-neutral-400">
              {{ t('settings.pages.modules.whatsapp.connection-description') }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <span
              class="rounded-full px-2 py-0.5 text-[10px] font-medium"
              :class="bridgeStatus?.loggedIn
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'"
            >
              {{ bridgeStatus?.loggedIn ? t('settings.pages.modules.whatsapp.connected') : t('settings.pages.modules.whatsapp.waiting') }}
            </span>
            <GhostButton
              v-if="bridgeStatus?.loggedIn"
              size="sm"
              :label="confirmingLogout ? t('settings.pages.modules.whatsapp.confirm-disconnect') : t('settings.pages.modules.whatsapp.disconnect')"
              @click="disconnectWhatsApp"
            />
          </div>
        </div>

        <FieldCheckbox
          :model-value="enabled"
          :label="t('settings.pages.modules.whatsapp.enabled')"
          :description="t('settings.pages.modules.whatsapp.enabled-description')"
          @update:model-value="value => enabled = Boolean(value)"
        />

        <p v-if="processing > 0" class="text-xs text-primary-600 dark:text-primary-300">
          {{ t('settings.pages.modules.whatsapp.processing', { count: processing }) }}
        </p>

        <p v-if="!whatsappBridge.available" class="text-xs text-amber-600 dark:text-amber-400">
          {{ t('settings.pages.modules.whatsapp.unavailable') }}
        </p>
        <p v-else-if="bridgeRequestError" class="text-xs text-red-600 dark:text-red-400">
          {{ t('settings.pages.modules.whatsapp.error', { error: bridgeRequestError }) }}
        </p>
        <template v-else-if="bridgeStatus?.loggedIn">
          <p class="text-xs text-neutral-600 dark:text-neutral-300">
            {{ t('settings.pages.modules.whatsapp.paired', { name: bridgeStatus.pushName || 'WhatsApp' }) }}
          </p>
        </template>
        <template v-else-if="bridgeStatus?.qr">
          <p class="text-xs text-neutral-600 dark:text-neutral-300">
            {{ t('settings.pages.modules.whatsapp.qr-description') }}
          </p>
          <img :src="bridgeStatus.qr" :alt="t('settings.pages.modules.whatsapp.qr-alt')" class="size-56 self-start rounded-lg bg-white p-2">
        </template>
        <p v-else class="text-xs text-neutral-500 dark:text-neutral-400">
          {{ bridgeStatus?.error || t('settings.pages.modules.whatsapp.connecting') }}
        </p>
      </div>
    </SettingsCard>

    <SettingsCard>
      <div class="flex flex-col gap-3">
        <FieldTextArea
          :model-value="prompt"
          :label="t('settings.pages.modules.whatsapp.prompt-title')"
          :description="t('settings.pages.modules.whatsapp.prompt-description')"
          :placeholder="t('settings.pages.modules.whatsapp.prompt-placeholder')"
          :rows="5"
          @update:model-value="value => prompt = value ?? ''"
        />
        <p v-if="!prompt.trim()" class="text-xs text-amber-600 dark:text-amber-400">
          {{ t('settings.pages.modules.whatsapp.prompt-missing') }}
        </p>
      </div>
    </SettingsCard>

    <SettingsCard>
      <div class="flex flex-col gap-4">
        <div>
          <h2 class="text-lg text-neutral-500 md:text-2xl dark:text-neutral-400">
            {{ t('settings.pages.modules.whatsapp.model-title') }}
          </h2>
          <div class="text-neutral-400 dark:text-neutral-400">
            <span>{{ t('settings.pages.modules.whatsapp.model-description') }}</span>
          </div>
        </div>

        <div class="max-w-full">
          <ScrollRow
            v-if="moduleChatProvidersMetadata.length > 0"
            as="fieldset"
            role="radiogroup"
          >
            <RadioCardSimple
              v-for="metadata in moduleChatProvidersMetadata"
              :id="`whatsapp-${metadata.id}`"
              :key="metadata.id"
              v-model="activeProvider"
              :data-settings-search="moduleProviderSearchKey('whatsapp', metadata.id)"
              name="whatsapp-provider"
              :value="metadata.id"
              :title="metadata.localizedName || 'Unknown'"
              :description="metadata.localizedDescription"
            >
              <template v-if="!metadata.id.startsWith('official-provider')" #topRight>
                <button
                  type="button"
                  :class="[
                    'rounded',
                    'bg-neutral-100',
                    'p-1',
                    'text-neutral-600',
                    'transition-colors',
                    'dark:bg-neutral-800/60 dark:text-neutral-300',
                    'hover:bg-neutral-200',
                    'dark:hover:bg-neutral-700/60',
                  ]"
                  @click.stop.prevent="handleDeleteProvider(metadata.id)"
                >
                  <div class="i-solar:trash-bin-trash-bold-duotone text-base" />
                </button>
              </template>

              <template v-if="configuredProviders[metadata.id] === false" #bottomRight>
                <div
                  :class="[
                    'rounded',
                    'bg-amber-100',
                    'px-2 py-0.5',
                    'text-xs text-amber-700 font-medium',
                    'dark:bg-amber-900/30 dark:text-amber-300',
                  ]"
                >
                  {{ t('settings.pages.modules.consciousness.sections.section.provider-model-selection.health_check_failed') }}
                </div>
              </template>
            </RadioCardSimple>
            <RouterLink
              to="/settings/providers"
              :class="[
                'relative min-w-50 w-fit',
                'flex flex-col items-center justify-center',
                'rounded-xl p-4',
                'border-2 border-solid border-neutral-100',
                'bg-white dark:border-neutral-900',
                'dark:bg-neutral-900/20',
                'hover:bg-neutral-50 dark:hover:bg-neutral-900/50',
                'transition-all duration-200 ease-in-out',
              ]"
            >
              <div class="i-solar:add-circle-line-duotone text-2xl text-neutral-500 dark:text-neutral-500" />
            </RouterLink>
          </ScrollRow>
          <div v-else>
            <RouterLink
              :class="[
                'flex items-center gap-3',
                'rounded-lg',
                'bg-neutral-50',
                'p-4',
                'transition-colors duration-200 ease-in-out',
                'dark:bg-neutral-800',
              ]"
              to="/settings/providers"
            >
              <div class="i-solar:warning-circle-line-duotone text-2xl text-amber-500 dark:text-amber-400" />
              <div class="flex flex-col">
                <span class="font-medium">{{ t('settings.pages.modules.whatsapp.no-providers-configured-title') }}</span>
                <span class="text-sm text-neutral-400 dark:text-neutral-500">{{ t('settings.pages.modules.whatsapp.no-providers-configured-description') }}</span>
              </div>
              <div class="i-solar:arrow-right-line-duotone ml-auto text-xl text-neutral-400 dark:text-neutral-500" />
            </RouterLink>
          </div>
        </div>

        <div v-if="activeProvider && supportsModelListing" class="flex flex-col gap-4">
          <div v-if="isLoadingActiveProviderModels" class="flex items-center justify-center py-4">
            <div class="mr-2 animate-spin">
              <div class="i-solar:spinner-line-duotone text-xl" />
            </div>
            <span>{{ t('settings.pages.modules.consciousness.sections.section.provider-model-selection.loading') }}</span>
          </div>

          <template v-else-if="activeProviderModelError">
            <Alert tone="danger" :title="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.error')">
              <pre class="whitespace-pre-wrap break-all">{{ String(activeProviderModelError) }}</pre>
            </Alert>
            <div class="mt-2">
              <label class="mb-1 block text-sm font-medium">
                {{ t('settings.pages.modules.consciousness.sections.section.provider-model-selection.manual_model_name') }}
              </label>
              <input
                v-model="activeModel"
                type="text"
                class="w-full border border-neutral-300 rounded bg-white px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
                :placeholder="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.manual_model_placeholder')"
              >
            </div>
          </template>

          <template v-else-if="providerModels.length === 0">
            <Alert tone="warning" :title="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.no_models')">
              {{ t('settings.pages.modules.consciousness.sections.section.provider-model-selection.no_models_description') }}
            </Alert>
            <RadioCardManySelect
              v-model:search-query="modelSearchQuery"
              :model-value="activeModel"
              :items="[]"
              :searchable="true"
              :allow-custom="true"
              :search-placeholder="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.search_placeholder')"
              :search-no-results-title="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.no_search_results')"
              :search-no-results-description="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.no_search_results_description', { query: modelSearchQuery })"
              :search-results-text="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.search_results', { count: '{count}', total: '{total}' })"
              :custom-input-placeholder="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.custom_model_placeholder')"
              :expand-button-text="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.expand')"
              :collapse-button-text="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.collapse')"
              @update:model-value="selectModel"
              @update:custom-value="updateCustomModelName"
            />
          </template>

          <template v-else>
            <RadioCardManySelect
              v-model:search-query="modelSearchQuery"
              :model-value="activeModel"
              :items="providerModels"
              :search-key-of="model => moduleModelSearchKey('whatsapp', activeProvider, model.id)"
              :searchable="true"
              :allow-custom="true"
              :search-placeholder="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.search_placeholder')"
              :search-no-results-title="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.no_search_results')"
              :search-no-results-description="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.no_search_results_description', { query: modelSearchQuery })"
              :search-results-text="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.search_results', { count: '{count}', total: '{total}' })"
              :custom-input-placeholder="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.custom_model_placeholder')"
              :expand-button-text="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.expand')"
              :collapse-button-text="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.collapse')"
              expanded-class="mb-12"
              @update:model-value="selectModel"
              @update:custom-value="updateCustomModelName"
            />
          </template>
        </div>

        <div v-else-if="activeProvider && !supportsModelListing" class="flex flex-col gap-4">
          <Alert tone="info" :title="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.not_supported')">
            {{ t('settings.pages.modules.consciousness.sections.section.provider-model-selection.not_supported_description') }}
          </Alert>
          <div class="mt-2">
            <label class="mb-1 block text-sm font-medium">
              {{ t('settings.pages.modules.consciousness.sections.section.provider-model-selection.manual_model_name') }}
            </label>
            <input
              v-model="activeModel"
              type="text"
              class="w-full border border-neutral-300 rounded bg-white px-3 py-2 dark:border-neutral-700 dark:bg-neutral-900"
              :placeholder="t('settings.pages.modules.consciousness.sections.section.provider-model-selection.manual_model_placeholder')"
            >
          </div>
        </div>
      </div>
    </SettingsCard>

    <SettingsCard>
      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 class="text-sm font-semibold">
              {{ t('settings.pages.modules.whatsapp.chats-title') }}
            </h4>
            <p class="text-xs text-neutral-500 dark:text-neutral-400">
              {{ t('settings.pages.modules.whatsapp.chats-description') }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs text-neutral-500 dark:text-neutral-400">
              {{ t('settings.pages.modules.whatsapp.chats-selected-count', { count: selectedCount }) }}
            </span>
            <GhostButton
              size="sm"
              icon="i-solar:refresh-bold-duotone"
              :label="t('settings.pages.modules.whatsapp.chats-refresh')"
              @click="store.refreshChats()"
            />
          </div>
        </div>

        <p v-if="!bridgeStatus?.loggedIn" class="rounded-lg bg-white px-3 py-4 text-xs text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
          {{ t('settings.pages.modules.whatsapp.chats-connect-first') }}
        </p>

        <template v-else>
          <div class="flex flex-wrap gap-2">
            <input
              v-model="chatSearch"
              type="search"
              :placeholder="t('settings.pages.modules.whatsapp.chats-search-placeholder')"
              :aria-label="t('settings.pages.modules.whatsapp.chats-search-placeholder')"
              class="min-w-48 flex-1 border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-1.5 text-sm outline-none dark:border-primary-900/60 dark:bg-neutral-950"
            >
            <select
              v-model="chatType"
              :aria-label="t('settings.pages.modules.whatsapp.chats-filter-all')"
              class="border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-1.5 text-sm outline-none dark:border-primary-900/60 dark:bg-neutral-950"
            >
              <option value="all">
                {{ t('settings.pages.modules.whatsapp.chats-filter-all') }}
              </option>
              <option value="individual">
                {{ t('settings.pages.modules.whatsapp.chats-filter-individual') }}
              </option>
              <option value="group">
                {{ t('settings.pages.modules.whatsapp.chats-filter-group') }}
              </option>
            </select>
          </div>

          <p v-if="isLoadingChats && !chatsForSelection.length" class="text-xs text-neutral-500 dark:text-neutral-400">
            {{ t('settings.pages.modules.whatsapp.chats-loading') }}
          </p>
          <p v-else-if="chatsError" class="text-xs text-red-600 dark:text-red-400">
            {{ chatsError }}
          </p>
          <p v-else-if="!chatsForSelection.length" class="rounded-lg bg-white px-3 py-4 text-xs text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
            {{ t('settings.pages.modules.whatsapp.chats-empty') }}
          </p>
          <p v-else-if="!filteredChats.length" class="rounded-lg bg-white px-3 py-4 text-xs text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
            {{ t('settings.pages.modules.whatsapp.chats-no-results') }}
          </p>
          <div v-else class="max-h-96 flex flex-col gap-1 overflow-y-auto rounded-lg bg-white p-2 dark:bg-white/5">
            <label
              v-for="chat in filteredChats"
              :key="chat.id"
              class="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-neutral-100 dark:hover:bg-white/10"
            >
              <span class="min-w-0 flex items-center gap-2">
                <input
                  type="checkbox"
                  :checked="store.isChatSelected(chat.id)"
                  :aria-label="chatLabel(chat)"
                  @change="toggleChat(chat, ($event.target as HTMLInputElement).checked)"
                >
                <span class="truncate font-medium">{{ chatLabel(chat) }}</span>
              </span>
              <span
                class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium"
                :class="chat.isGroup
                  ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                  : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'"
              >
                {{ chat.isGroup ? t('settings.pages.modules.whatsapp.chats-type-group') : t('settings.pages.modules.whatsapp.chats-type-individual') }}
              </span>
            </label>
          </div>
        </template>
      </div>
    </SettingsCard>

    <SettingsCard>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold">
            {{ t('settings.pages.modules.whatsapp.events-title') }}
          </h3>
          <p class="text-xs text-neutral-500 dark:text-neutral-400">
            {{ t('settings.pages.modules.whatsapp.events-description') }}
          </p>
        </div>
        <GhostButton v-if="events.length" size="sm" :label="t('settings.pages.modules.whatsapp.clear-events')" @click="store.clearEvents()" />
      </div>

      <p v-if="!events.length" class="rounded-lg bg-white px-3 py-4 text-xs text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
        {{ t('settings.pages.modules.whatsapp.events-empty') }}
      </p>

      <div v-for="event in recentEvents" :key="event.id" class="flex flex-col gap-1 rounded-lg bg-white p-3 dark:bg-white/5">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold">{{ event.chatName }}</span>
            <span class="text-neutral-500 dark:text-neutral-400">{{ event.senderName }} · {{ event.messageType }}</span>
          </div>
          <div class="flex items-center gap-2">
            <span
              class="rounded-full px-2 py-0.5 text-[10px] font-medium"
              :class="event.status === 'answered'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : event.status === 'ignored'
                  ? 'bg-neutral-500/15 text-neutral-600 dark:text-neutral-300'
                  : 'bg-red-500/15 text-red-700 dark:text-red-300'"
            >
              {{ statusLabel(event.status) }}
            </span>
            <span class="text-neutral-400">{{ formatTime(event.receivedAt) }}</span>
          </div>
        </div>
        <p v-if="event.result" class="whitespace-pre-wrap text-sm text-neutral-700 dark:text-neutral-200">
          {{ event.result }}
        </p>
        <p v-if="event.error" class="whitespace-pre-wrap text-xs text-red-600 dark:text-red-400">
          {{ event.error }}
        </p>
      </div>
    </SettingsCard>
  </div>
</template>

<route lang="yaml">
meta:
  layout: settings
  titleKey: settings.pages.modules.whatsapp.title
  subtitleKey: settings.title
  descriptionKey: settings.pages.modules.whatsapp.description
  stageTransition:
    name: slide
</route>
