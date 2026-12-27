<script setup lang="ts">
import type { SpeechProvider } from '@proj-airi/provider-inference'

import { SpeechPlayground, SpeechProviderSettings } from '@proj-airi/stage-ui/components'
import { useProviderValidation } from '@proj-airi/stage-ui/composables/use-provider-validation'
import { useSpeechStore } from '@proj-airi/stage-ui/stores/modules/speech'
import { useProviderConfigStore } from '@proj-airi/stage-ui/stores/providers/config'
import { useProviderStore } from '@proj-airi/stage-ui/stores/providers/provider'
import { Alert, Button, FieldRange } from '@proj-airi/ui'
import { storeToRefs } from 'pinia'
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const providerId = 'kitsune-tts'
const defaultModel = 'nyra-250k'
const { t } = useI18n()
const speechStore = useSpeechStore()
const providersStore = useProviderStore()
const providerStore = useProviderConfigStore()
const { configuredProviders } = storeToRefs(providerStore)

const availableVoices = computed(() => speechStore.availableVoices[providerId] || [])
const voicesLoading = computed(() => speechStore.voiceCatalogStatus[providerId]?.loading ?? false)
const { forceValid, isValid, isValidating, validationMessage } = useProviderValidation(providerId)

watch(() => configuredProviders.value[providerId], async (configured) => {
  if (!configured)
    return
  try {
    if (!providersStore.getModelsForProvider(providerId).length)
      await providersStore.fetchModelsForProvider(providerId)
    await speechStore.loadVoicesForProvider(providerId)
  }
  catch (error) {
    console.error('[Kitsune TTS Settings] Failed to load voices:', error)
  }
}, { immediate: true })

async function handleGenerateSpeech(input: string, voiceId: string) {
  const provider = await providersStore.getProviderInstance<SpeechProvider>(providerId)
  if (!provider)
    throw new Error('Failed to initialize speech provider')

  const config = providerStore.getProviderConfig(providerId)
  const selectedVoice = availableVoices.value.find(voice => voice.id === voiceId)
  const model = selectedVoice?.compatibleModels?.[0] ?? defaultModel
  return await speechStore.speech(
    provider,
    model,
    input,
    voiceId,
    { ...config },
  )
}
</script>

<template>
  <SpeechProviderSettings
    :provider-id="providerId"
    :default-model="defaultModel"
    hide-api-key
  >
    <template #basic-settings>
      <Alert v-if="isValidating > 0" tone="info" loading :title="t('settings.dialogs.onboarding.validationRunning')" />
      <Alert v-else-if="!isValid && validationMessage" tone="danger" :title="t('settings.dialogs.onboarding.validationFailed')">
        <div :class="['whitespace-pre-wrap break-all']">
          {{ validationMessage }}
        </div>
        <template #actions>
          <Button size="sm" color="red" @click="forceValid">
            {{ t('settings.pages.providers.common.continueAnyway') }}
          </Button>
        </template>
      </Alert>
      <Alert v-else-if="isValid" tone="success" :title="t('settings.dialogs.onboarding.validationSuccess')" />
    </template>

    <template #voice-settings="{ voiceSettings }">
      <div class="flex flex-col gap-4">
        <FieldRange
          v-model="voiceSettings.speed"
          :label="t('settings.pages.providers.provider.common.fields.field.speed.label')"
          :description="t('settings.pages.providers.provider.common.fields.field.speed.description')"
          :min="0.5" :max="2" :step="0.01"
        />
        <FieldRange
          v-model="voiceSettings.noiseScale"
          :label="t('settings.pages.providers.provider.kitsune-tts.fields.field.noise-scale.label')"
          :description="t('settings.pages.providers.provider.kitsune-tts.fields.field.noise-scale.description')"
          :min="0" :max="1.5" :step="0.01"
        />
      </div>
    </template>

    <template #playground>
      <SpeechPlayground
        :available-voices="availableVoices"
        :generate-speech="handleGenerateSpeech"
        :api-key-configured="true"
        :voices-loading="voicesLoading"
        :default-text="t('settings.pages.providers.provider.kitsune-tts.playground.default-text')"
      />
    </template>
  </SpeechProviderSettings>
</template>

<route lang="yaml">
  meta:
    layout: settings
    stageTransition:
      name: slide
</route>
