import { useElectronEventaContext, useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { setWhatsAppBridge, useWhatsAppStore } from '@proj-airi/stage-ui/stores/modules/whatsapp'
import { watch } from 'vue'

import {
  integrationsFetchResource,
  integrationsGetWhatsAppBridgeInfo,
  integrationsNotify,
  integrationsSetWebhooks,
  integrationWebhookReceived,
} from '../../shared/eventa/integrations'

/**
 * Connects the renderer integration runtime to the Electron main webhook server.
 * The main process owns the loopback HTTP endpoint, notifications, outbound requests, and media download.
 */
export function initializeIntegrationsBridge(params: {
  isLeader: () => boolean
  onLeadershipChange?: (listener: (isLeader: boolean) => void) => () => void
}) {
  const store = useWhatsAppStore()
  const context = useElectronEventaContext().value
  const setWebhooks = useElectronEventaInvoke(integrationsSetWebhooks)
  const notify = useElectronEventaInvoke(integrationsNotify)
  const fetchResource = useElectronEventaInvoke(integrationsFetchResource)
  const getWhatsAppBridgeInfo = useElectronEventaInvoke(integrationsGetWhatsAppBridgeInfo)

  setWhatsAppBridge({
    async syncWebhooks(items) {
      return await setWebhooks(items)
    },
    async notify(payload) {
      await notify(payload)
    },
    async fetchResource(url) {
      return await fetchResource({ url })
    },
  })

  const stopWatch = watch(
    () => store.webhookRegistration,
    () => {
      if (!params.isLeader())
        return
      void store.syncWebhooks()
    },
    { deep: true, immediate: true },
  )

  const stopWebhook = context.on(integrationWebhookReceived, ({ body }) => {
    if (!body || !params.isLeader())
      return
    void store.handleIncomingWebhook(body)
  })

  if (params.isLeader()) {
    store.ensureToken()
    void store.syncWebhooks()
  }
  const stopLeadership = params.onLeadershipChange?.((isLeader) => {
    if (isLeader) {
      store.ensureToken()
      void store.syncWebhooks()
    }
  })
  void getWhatsAppBridgeInfo()
    .then(info => store.setWhatsAppBridgeInfo(info))
    .catch(() => {})

  return () => {
    stopLeadership?.()
    stopWatch()
    stopWebhook()
    setWhatsAppBridge(undefined)
  }
}
