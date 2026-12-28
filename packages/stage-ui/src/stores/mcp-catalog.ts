import type { McpToolDescriptor } from '../types/mcp'

import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * The connected MCP tool catalog, replicated from the leader so every window
 * can list and toggle individual tools in the tool settings page.
 */
export const useMcpCatalogStore = defineStore('mcp-catalog', () => {
  const descriptors = ref<McpToolDescriptor[]>([])

  function setDescriptors(next: readonly McpToolDescriptor[]) {
    descriptors.value = structuredClone(next.map(descriptor => ({ ...descriptor })))
  }

  return {
    descriptors,
    setDescriptors,
  }
}, {
  synced: {
    state: true,
  },
})
