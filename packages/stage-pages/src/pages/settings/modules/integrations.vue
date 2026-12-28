<script setup lang="ts">
import type { IntegrationItem } from '@proj-airi/stage-ui/libs/integrations/types'

import { errorMessageFrom } from '@moeru/std'
import { INTEGRATION_RECIPES } from '@proj-airi/stage-ui/libs/integrations/recipes'
import { useIntegrationsStore } from '@proj-airi/stage-ui/stores/integrations'
import { useConsciousnessStore } from '@proj-airi/stage-ui/stores/modules/consciousness'
import { useProviderStore } from '@proj-airi/stage-ui/stores/providers/provider'
import { Button, FieldCheckbox, FieldInput, FieldTextArea, GhostButton, SettingsCard } from '@proj-airi/ui'
import { format, parseISO } from 'date-fns'
import { storeToRefs } from 'pinia'
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const store = useIntegrationsStore()
const consciousness = useConsciousnessStore()
const providersStore = useProviderStore()
const { integrations, events, processing, serverInfo, whatsappBridge } = storeToRefs(store)

interface WhatsAppBridgeStatus {
  ok: boolean
  service?: string
  connected: boolean
  loggedIn: boolean
  jid?: string
  pushName?: string
  qr?: string
  error?: string
  webhooks: number
}

const bridgeStatus = ref<WhatsAppBridgeStatus | null>(null)
const bridgeRequestError = ref('')
const confirmingLogout = ref(false)
let bridgeTimer: ReturnType<typeof setInterval> | undefined

const copiedId = ref('')
const confirmingDeleteId = ref('')
const chatInputs = reactive<Record<string, { id: string, name: string }>>({})

const chatProviders = computed(() => providersStore.configuredChatProvidersMetadata.map(provider => ({
  id: provider.id,
  name: provider.name || provider.id,
})))

const hasWhatsApp = computed(() => integrations.value.some(item => item.kind === 'whatsapp'))

async function refreshBridgeStatus() {
  if (!hasWhatsApp.value)
    return
  try {
    const response = await fetch(`${whatsappBridge.value.url}/status`, { cache: 'no-store' })
    if (!response.ok)
      throw new Error(`HTTP ${response.status}`)
    bridgeStatus.value = await response.json() as WhatsAppBridgeStatus
    bridgeRequestError.value = ''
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
    await fetch(`${whatsappBridge.value.url}/logout`, { method: 'POST' })
    await refreshBridgeStatus()
  }
  catch (error) {
    bridgeRequestError.value = errorMessageFrom(error) ?? 'Falha ao desconectar'
  }
}

watch(
  () => [whatsappBridge.value.url, whatsappBridge.value.available, hasWhatsApp.value] as const,
  ([, available, hasWhatsAppNow]) => {
    if (bridgeTimer) {
      clearInterval(bridgeTimer)
      bridgeTimer = undefined
    }
    if (!available || !hasWhatsAppNow) {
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

const globalModelLabel = computed(() => {
  if (!consciousness.activeProvider || !consciousness.activeModel)
    return t('settings.pages.modules.integrations.model-global-missing')
  return `${consciousness.activeProvider} · ${consciousness.activeModel}`
})

function chatInput(id: string) {
  if (!chatInputs[id])
    chatInputs[id] = { id: '', name: '' }
  return chatInputs[id]
}

function update(id: string, patch: Partial<IntegrationItem>) {
  store.updateIntegration(id, patch)
}

async function copyWebhook(item: IntegrationItem) {
  try {
    await navigator.clipboard.writeText(store.webhookUrl(item))
    copiedId.value = item.id
    setTimeout(() => {
      if (copiedId.value === item.id)
        copiedId.value = ''
    }, 1800)
  }
  catch (error) {
    console.warn('[integrations] Falha ao copiar URL:', errorMessageFrom(error))
  }
}

function addChatFromDraft(item: IntegrationItem) {
  const draft = chatInput(item.id)
  if (!draft.id.trim())
    return
  store.addChat(item.id, draft.id, draft.name)
  draft.id = ''
  draft.name = ''
}

function removeIntegration(item: IntegrationItem) {
  if (confirmingDeleteId.value !== item.id) {
    confirmingDeleteId.value = item.id
    return
  }
  confirmingDeleteId.value = ''
  store.removeIntegration(item.id)
}

function modelPlaceholder(item: IntegrationItem) {
  if (item.providerId.trim())
    return t('settings.pages.modules.integrations.model-placeholder')
  return globalModelLabel.value
}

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
    return t('settings.pages.modules.integrations.status-answered')
  if (status === 'ignored')
    return t('settings.pages.modules.integrations.status-ignored')
  return t('settings.pages.modules.integrations.status-error')
}

const recentEvents = computed(() => events.value.slice(0, 30))
</script>

<template>
  <div class="flex flex-col gap-4 pb-12 font-normal">
    <p class="text-sm text-neutral-500 dark:text-neutral-400">
      {{ t('settings.pages.modules.integrations.page-description') }}
    </p>

    <SettingsCard>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex flex-col gap-1">
          <h3 class="text-sm font-semibold">
            {{ t('settings.pages.modules.integrations.server-title') }}
          </h3>
          <p class="text-xs text-neutral-500 dark:text-neutral-400">
            {{ t('settings.pages.modules.integrations.server-description') }}
          </p>
          <p class="text-xs text-neutral-500 font-mono dark:text-neutral-400">
            {{ serverInfo.baseUrl }}/api/integrations/&lt;id&gt;/webhook?token=&lt;token&gt;
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button size="sm" icon="i-simple-icons:whatsapp" :label="t('settings.pages.modules.integrations.add-whatsapp')" @click="store.createIntegration('whatsapp')" />
          <Button size="sm" variant="secondary" icon="i-solar:code-bold-duotone" :label="t('settings.pages.modules.integrations.add-webhook')" @click="store.createIntegration('webhook')" />
        </div>
      </div>
      <p v-if="!integrations.length" class="rounded-lg bg-white px-3 py-4 text-xs text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
        {{ t('settings.pages.modules.integrations.empty') }}
      </p>
      <p v-else-if="processing > 0" class="text-xs text-primary-600 dark:text-primary-300">
        {{ t('settings.pages.modules.integrations.processing', { count: processing }) }}
      </p>
    </SettingsCard>

    <SettingsCard v-for="item in integrations" :key="item.id">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0 flex flex-1 items-center gap-2">
          <span
            :class="item.kind === 'whatsapp' ? 'i-simple-icons:whatsapp' : 'i-solar:code-bold-duotone'"
            class="size-5 shrink-0 text-primary-500 dark:text-primary-300"
            aria-hidden="true"
          />
          <input
            :value="item.name"
            :aria-label="t('settings.pages.modules.integrations.name')"
            class="min-w-0 flex-1 border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-1.5 text-sm font-medium outline-none dark:border-primary-900/60 dark:bg-neutral-950"
            @input="update(item.id, { name: ($event.target as HTMLInputElement).value })"
          >
        </div>
        <div class="flex items-center gap-2">
          <span class="rounded-full px-2 py-0.5 text-[10px] font-medium" :class="item.enabled ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-neutral-500/15 text-neutral-600 dark:text-neutral-300'">
            {{ item.enabled ? t('settings.pages.modules.integrations.enabled') : t('settings.pages.modules.integrations.disabled') }}
          </span>
          <GhostButton size="sm" icon="i-solar:trash-bin-trash-bold-duotone" :label="confirmingDeleteId === item.id ? t('settings.pages.modules.integrations.confirm-delete') : t('settings.pages.modules.integrations.delete')" @click="removeIntegration(item)" />
        </div>
      </div>

      <FieldCheckbox
        :model-value="item.enabled"
        :label="t('settings.pages.modules.integrations.enabled')"
        :description="t('settings.pages.modules.integrations.enabled-description')"
        @update:model-value="value => update(item.id, { enabled: Boolean(value) })"
      />

      <div class="flex flex-col gap-2 rounded-lg bg-white p-3 dark:bg-white/5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="text-xs text-neutral-500 font-medium dark:text-neutral-400">
              {{ t('settings.pages.modules.integrations.webhook-url') }}
            </div>
            <code class="break-all text-xs text-neutral-700 dark:text-neutral-300">{{ store.webhookUrl(item) }}</code>
          </div>
          <div class="flex gap-2">
            <GhostButton size="sm" icon="i-solar:copy-bold-duotone" :label="copiedId === item.id ? t('settings.pages.modules.integrations.copied') : t('settings.pages.modules.integrations.copy')" @click="copyWebhook(item)" />
            <GhostButton size="sm" :label="t('settings.pages.modules.integrations.regenerate-token')" @click="store.regenerateToken(item.id)" />
          </div>
        </div>
      </div>

      <div v-if="item.kind === 'whatsapp'" class="flex flex-col gap-3 rounded-lg bg-white p-3 dark:bg-white/5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 class="text-sm font-semibold">
              {{ t('settings.pages.modules.integrations.whatsapp-title') }}
            </h4>
            <p class="text-xs text-neutral-500 dark:text-neutral-400">
              {{ t('settings.pages.modules.integrations.whatsapp-description') }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <span
              class="rounded-full px-2 py-0.5 text-[10px] font-medium"
              :class="bridgeStatus?.loggedIn
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'"
            >
              {{ bridgeStatus?.loggedIn ? t('settings.pages.modules.integrations.whatsapp-connected') : t('settings.pages.modules.integrations.whatsapp-waiting') }}
            </span>
            <GhostButton
              v-if="bridgeStatus?.loggedIn"
              size="sm"
              :label="confirmingLogout ? t('settings.pages.modules.integrations.whatsapp-confirm-disconnect') : t('settings.pages.modules.integrations.whatsapp-disconnect')"
              @click="disconnectWhatsApp"
            />
          </div>
        </div>

        <p v-if="!whatsappBridge.available" class="text-xs text-amber-600 dark:text-amber-400">
          {{ t('settings.pages.modules.integrations.whatsapp-unavailable') }}
        </p>
        <p v-else-if="bridgeRequestError" class="text-xs text-red-600 dark:text-red-400">
          {{ t('settings.pages.modules.integrations.whatsapp-error', { error: bridgeRequestError }) }}
        </p>
        <template v-else-if="bridgeStatus?.loggedIn">
          <p class="text-xs text-neutral-600 dark:text-neutral-300">
            {{ t('settings.pages.modules.integrations.whatsapp-paired', { name: bridgeStatus.pushName || bridgeStatus.jid || 'WhatsApp', jid: bridgeStatus.jid || '' }) }}
          </p>
        </template>
        <template v-else-if="bridgeStatus?.qr">
          <p class="text-xs text-neutral-600 dark:text-neutral-300">
            {{ t('settings.pages.modules.integrations.whatsapp-qr-description') }}
          </p>
          <img :src="bridgeStatus.qr" :alt="t('settings.pages.modules.integrations.whatsapp-qr-alt')" class="size-56 self-start rounded-lg bg-white p-2">
        </template>
        <p v-else class="text-xs text-neutral-500 dark:text-neutral-400">
          {{ bridgeStatus?.error || t('settings.pages.modules.integrations.whatsapp-connecting') }}
        </p>
        <p v-if="bridgeStatus" class="text-[11px] text-neutral-400">
          {{ t('settings.pages.modules.integrations.whatsapp-targets', { count: bridgeStatus.webhooks, url: whatsappBridge.url }) }}
        </p>
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <label class="flex flex-col gap-2">
          <span class="text-sm font-medium">{{ t('settings.pages.modules.integrations.recipe') }}</span>
          <span class="text-xs text-neutral-500 dark:text-neutral-400">{{ t('settings.pages.modules.integrations.recipe-description') }}</span>
          <select
            :value="item.recipeId"
            class="border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-2 text-sm outline-none dark:border-primary-900/60 dark:bg-neutral-950"
            @change="update(item.id, { recipeId: ($event.target as HTMLSelectElement).value as IntegrationItem['recipeId'] })"
          >
            <option v-for="recipe in INTEGRATION_RECIPES" :key="recipe.id" :value="recipe.id">
              {{ recipe.title }} — {{ recipe.description }}
            </option>
          </select>
        </label>

        <label class="flex flex-col gap-2">
          <span class="text-sm font-medium">{{ t('settings.pages.modules.integrations.chat-mode') }}</span>
          <span class="text-xs text-neutral-500 dark:text-neutral-400">{{ t('settings.pages.modules.integrations.chat-mode-description') }}</span>
          <select
            :value="item.chatMode"
            class="border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-2 text-sm outline-none dark:border-primary-900/60 dark:bg-neutral-950"
            @change="update(item.id, { chatMode: ($event.target as HTMLSelectElement).value as IntegrationItem['chatMode'] })"
          >
            <option value="all">{{ t('settings.pages.modules.integrations.chat-mode-all') }}</option>
            <option value="selected">{{ t('settings.pages.modules.integrations.chat-mode-selected') }}</option>
          </select>
        </label>
      </div>

      <FieldTextArea
        :model-value="item.generalPrompt"
        :label="t('settings.pages.modules.integrations.general-prompt')"
        :description="t('settings.pages.modules.integrations.general-prompt-description')"
        :placeholder="t('settings.pages.modules.integrations.general-prompt-placeholder')"
        :rows="4"
        @update:model-value="value => update(item.id, { generalPrompt: value ?? '' })"
      />

      <div class="grid gap-4 lg:grid-cols-2">
        <label class="flex flex-col gap-2">
          <span class="text-sm font-medium">{{ t('settings.pages.modules.integrations.provider') }}</span>
          <span class="text-xs text-neutral-500 dark:text-neutral-400">{{ t('settings.pages.modules.integrations.provider-description', { global: globalModelLabel }) }}</span>
          <select
            :value="item.providerId"
            class="border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-2 text-sm outline-none dark:border-primary-900/60 dark:bg-neutral-950"
            @change="update(item.id, { providerId: ($event.target as HTMLSelectElement).value })"
          >
            <option value="">{{ t('settings.pages.modules.integrations.model-global-option') }}</option>
            <option v-for="provider in chatProviders" :key="provider.id" :value="provider.id">
              {{ provider.name }}
            </option>
          </select>
        </label>
        <FieldInput
          :model-value="item.modelId"
          :label="t('settings.pages.modules.integrations.model-id')"
          :description="t('settings.pages.modules.integrations.model-id-description')"
          :placeholder="modelPlaceholder(item)"
          @update:model-value="value => update(item.id, { modelId: value ?? '' })"
        />
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <FieldInput
          :model-value="item.ownerName"
          :label="t('settings.pages.modules.integrations.owner-name')"
          :description="t('settings.pages.modules.integrations.owner-name-description')"
          :placeholder="t('settings.pages.modules.integrations.owner-name-placeholder')"
          @update:model-value="value => update(item.id, { ownerName: value ?? '' })"
        />
        <FieldInput
          :model-value="item.ownerIds"
          :label="t('settings.pages.modules.integrations.owner-ids')"
          :description="t('settings.pages.modules.integrations.owner-ids-description')"
          :placeholder="t('settings.pages.modules.integrations.owner-ids-placeholder')"
          @update:model-value="value => update(item.id, { ownerIds: value ?? '' })"
        />
      </div>

      <div class="flex flex-col gap-3 rounded-lg bg-white p-3 dark:bg-white/5">
        <div>
          <h4 class="text-sm font-semibold">
            {{ t('settings.pages.modules.integrations.chats-title') }}
          </h4>
          <p class="text-xs text-neutral-500 dark:text-neutral-400">
            {{ t('settings.pages.modules.integrations.chats-description') }}
          </p>
        </div>

        <div v-if="!item.chats.length" class="text-xs text-neutral-500 dark:text-neutral-400">
          {{ t('settings.pages.modules.integrations.no-chats') }}
        </div>

        <div v-for="chat in item.chats" :key="chat.id" class="flex flex-col gap-2 border border-neutral-200 rounded-lg p-3 dark:border-neutral-700">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                :checked="chat.selected"
                :aria-label="t('settings.pages.modules.integrations.chat-selected')"
                @change="store.updateChat(item.id, chat.id, { selected: ($event.target as HTMLInputElement).checked })"
              >
              <span class="font-medium">{{ chat.name || chat.id }}</span>
              <code class="text-[11px] text-neutral-500 dark:text-neutral-400">{{ chat.id }}</code>
            </label>
            <div class="flex items-center gap-2">
              <span v-if="chat.lastSeenAt" class="text-[11px] text-neutral-400">{{ formatTime(chat.lastSeenAt) }}</span>
              <GhostButton size="sm" icon="i-solar:trash-bin-trash-bold-duotone" :label="t('settings.pages.modules.integrations.remove-chat')" @click="store.removeChat(item.id, chat.id)" />
            </div>
          </div>
          <textarea
            :value="chat.prompt"
            :rows="2"
            :placeholder="t('settings.pages.modules.integrations.chat-prompt-placeholder')"
            :aria-label="t('settings.pages.modules.integrations.chat-prompt')"
            class="w-full border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-2 text-sm outline-none dark:border-primary-900/60 dark:bg-neutral-950"
            @input="store.updateChat(item.id, chat.id, { prompt: ($event.target as HTMLTextAreaElement).value })"
          />
        </div>

        <div class="flex flex-wrap items-end gap-2">
          <input
            v-model="chatInput(item.id).id"
            :placeholder="t('settings.pages.modules.integrations.chat-id-placeholder')"
            :aria-label="t('settings.pages.modules.integrations.chat-id')"
            class="min-w-40 flex-1 border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-1.5 text-sm outline-none dark:border-primary-900/60 dark:bg-neutral-950"
          >
          <input
            v-model="chatInput(item.id).name"
            :placeholder="t('settings.pages.modules.integrations.chat-name-placeholder')"
            :aria-label="t('settings.pages.modules.integrations.chat-name')"
            class="min-w-40 flex-1 border-2 border-primary-100 rounded-lg border-solid bg-white px-3 py-1.5 text-sm outline-none dark:border-primary-900/60 dark:bg-neutral-950"
          >
          <GhostButton size="sm" icon="i-solar:add-circle-bold-duotone" :label="t('settings.pages.modules.integrations.add-chat')" @click="addChatFromDraft(item)" />
        </div>
      </div>

      <div class="flex flex-col gap-3 rounded-lg bg-white p-3 dark:bg-white/5">
        <div>
          <h4 class="text-sm font-semibold">
            {{ t('settings.pages.modules.integrations.response-title') }}
          </h4>
          <p class="text-xs text-neutral-500 dark:text-neutral-400">
            {{ t('settings.pages.modules.integrations.response-description') }}
          </p>
        </div>
        <FieldInput
          :model-value="item.responseWebhookUrl"
          :label="t('settings.pages.modules.integrations.response-url')"
          :placeholder="t('settings.pages.modules.integrations.response-url-placeholder')"
          @update:model-value="value => update(item.id, { responseWebhookUrl: value ?? '' })"
        />
        <FieldInput
          :model-value="item.responseWebhookToken"
          type="password"
          :label="t('settings.pages.modules.integrations.response-token')"
          :placeholder="t('settings.pages.modules.integrations.response-token-placeholder')"
          @update:model-value="value => update(item.id, { responseWebhookToken: value ?? '' })"
        />
      </div>
    </SettingsCard>

    <SettingsCard>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold">
            {{ t('settings.pages.modules.integrations.events-title') }}
          </h3>
          <p class="text-xs text-neutral-500 dark:text-neutral-400">
            {{ t('settings.pages.modules.integrations.events-description') }}
          </p>
        </div>
        <GhostButton v-if="events.length" size="sm" :label="t('settings.pages.modules.integrations.clear-events')" @click="store.clearEvents()" />
      </div>

      <p v-if="!events.length" class="rounded-lg bg-white px-3 py-4 text-xs text-neutral-500 dark:bg-white/5 dark:text-neutral-400">
        {{ t('settings.pages.modules.integrations.events-empty') }}
      </p>

      <div v-for="event in recentEvents" :key="event.id" class="flex flex-col gap-1 rounded-lg bg-white p-3 dark:bg-white/5">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold">{{ event.integrationName }}</span>
            <span class="text-neutral-500 dark:text-neutral-400">{{ event.chatName }} · {{ event.senderName }} · {{ event.messageType }}</span>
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
  titleKey: settings.pages.modules.integrations.title
  subtitleKey: settings.title
  descriptionKey: settings.pages.modules.integrations.description
  icon: i-solar:link-circle-bold-duotone
  settingsEntry: true
  stageTransition:
    name: slide
    pageSpecificAvailable: true
</route>
