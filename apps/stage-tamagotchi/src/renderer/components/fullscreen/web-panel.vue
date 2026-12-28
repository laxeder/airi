<script setup lang="ts">
import { computed } from 'vue'

import { webPanelLabel, webPanelUrl } from './web-panel-config'

const src = computed(() => webPanelUrl)
const title = computed(() => webPanelLabel || 'Painel Web')
</script>

<template>
  <div :class="['h-full w-full flex flex-col', 'bg-neutral-950']">
    <iframe
      v-if="src"
      :src="src"
      :title="title"
      :class="['h-full w-full flex-1 border-0', 'bg-[#0b0f14]']"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
      allow="clipboard-read; clipboard-write"
    />
    <div v-else :class="['h-full flex items-center justify-center p-6 text-sm text-neutral-400']">
      Painel Web não configurado.
    </div>
  </div>
</template>
