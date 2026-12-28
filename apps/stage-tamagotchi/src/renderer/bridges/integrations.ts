import { useElectronEventaContext, useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { setIntegrationsBridge, useIntegrationsStore } from '@proj-airi/stage-ui/stores/integrations'
import { watch } from 'vue'

import {
  integrationsFetchResource,
  integrationsGetWhatsAppBridgeInfo,
  integrationsNotify,
  integrationsPostWebhook,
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
  const store = useIntegrationsStore()
  const context = useElectronEventaContext().value
  const setWebhooks = useElectronEventaInvoke(integrationsSetWebhooks)
  const notify = useElectronEventaInvoke(integrationsNotify)
  const postWebhook = useElectronEventaInvoke(integrationsPostWebhook)
  const fetchResource = useElectronEventaInvoke(integrationsFetchResource)
  const getWhatsAppBridgeInfo = useElectronEventaInvoke(integrationsGetWhatsAppBridgeInfo)

  setIntegrationsBridge({
    async syncWebhooks(items) {
      return await setWebhooks(items)
    },
    async notify(payload) {
      await notify(payload)
    },
    async postWebhook(payload) {
      return await postWebhook(payload)
    },
    async fetchResource(url) {
      return await fetchResource({ url })
    },
  })

  const stopWatch = watch(
    () => store.webhookRegistrations,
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

  if (params.isLeader())
    void store.syncWebhooks()
  const stopLeadership = params.onLeadershipChange?.((isLeader) => {
    if (isLeader)
      void store.syncWebhooks()
  })
  void getWhatsAppBridgeInfo()
    .then(info => store.setWhatsAppBridgeInfo(info))
    .catch(() => {})

  return () => {
    stopLeadership?.()
    stopWatch()
    stopWebhook()
    setIntegrationsBridge(undefined)
  }
}
