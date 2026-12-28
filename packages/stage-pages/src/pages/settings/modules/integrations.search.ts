import type { SettingsSearchModule } from '@proj-airi/stage-ui/libs/settings-search'

import { useIntegrationsStore } from '@proj-airi/stage-ui/stores/integrations'

export default {
  routes: [{
    path: '/settings/modules/integrations',
    items: async () => {
      const store = useIntegrationsStore()
      return store.integrations.map(item => ({ title: item.name, key: `integration:${item.id}` }))
    },
  }],
} satisfies SettingsSearchModule
