<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'

import { useFullscreenStore } from '../../stores/fullscreen'
import { hasWebPanel, webPanelAutoOpen, webPanelUrl } from './web-panel-config'

// Abre o painel web quando o serviço configurado passa a informar uma sessão ativa em /healthz.
// O watcher não reabre o painel se o usuário fechar enquanto a mesma sessão continua ativa.
const fullscreen = useFullscreenStore()
let timer: ReturnType<typeof setInterval> | undefined
let lastActiveId: string | null = null
let stopped = false

async function check() {
  if (stopped || !hasWebPanel() || !webPanelAutoOpen)
    return
  try {
    const base = webPanelUrl.endsWith('/') ? webPanelUrl : `${webPanelUrl}/`
    const response = await fetch(new URL('healthz', base), { cache: 'no-store' })
    if (!response.ok)
      return
    const data = await response.json() as { activeSessionId?: unknown }
    const activeId = typeof data?.activeSessionId === 'string' && data.activeSessionId ? data.activeSessionId : null
    if (activeId && activeId !== lastActiveId) {
      if (fullscreen.phase !== 'open' || fullscreen.surface !== 'web')
        await fullscreen.open('web')
    }
    lastActiveId = activeId
  }
  catch {}
}

onMounted(() => {
  if (!hasWebPanel() || !webPanelAutoOpen)
    return
  void check()
  timer = setInterval(() => void check(), 1000)
})

onBeforeUnmount(() => {
  stopped = true
  if (timer)
    clearInterval(timer)
})
</script>

<template>
  <span v-if="false" />
</template>
