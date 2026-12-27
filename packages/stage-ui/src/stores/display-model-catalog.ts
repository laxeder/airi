import type { CatalogDisplayModel } from '../libs/display-model-catalog'

import { errorMessageFrom } from '@moeru/std'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { displayModelCatalog, downloadCatalogModel } from '../libs/display-model-catalog'
import { DisplayModelFormat, useDisplayModelsStore } from './display-models'

export const useDisplayModelCatalogStore = defineStore('display-model-catalog', () => {
  const displayModelsStore = useDisplayModelsStore()
  const catalog = displayModelCatalog
  const installingIds = ref<string[]>([])
  const progress = ref<Record<string, number>>({})
  const errors = ref<Record<string, string>>({})
  const controllers = new Map<string, AbortController>()

  const installedIds = computed(() => new Set(
    displayModelsStore.displayModels
      .filter(model => model.type === 'file' && model.catalogId)
      .map(model => model.type === 'file' ? model.catalogId : undefined)
      .filter((id): id is string => !!id),
  ))

  function isInstalled(id: string) {
    return installedIds.value.has(id)
  }

  function isInstalling(id: string) {
    return installingIds.value.includes(id)
  }

  function clearError(id: string) {
    const { [id]: _removed, ...rest } = errors.value
    errors.value = rest
  }

  function cancelInstall(id: string) {
    controllers.get(id)?.abort()
  }

  async function install(entry: CatalogDisplayModel) {
    if (isInstalled(entry.id) || isInstalling(entry.id))
      return undefined

    clearError(entry.id)
    installingIds.value = [...installingIds.value, entry.id]
    progress.value = { ...progress.value, [entry.id]: 0 }
    const controller = new AbortController()
    controllers.set(entry.id, controller)

    try {
      const file = await downloadCatalogModel(entry, {
        signal: controller.signal,
        onProgress: (received, total) => {
          const percent = total > 0 ? Math.min(99, Math.floor(received / total * 100)) : 0
          if (progress.value[entry.id] !== percent)
            progress.value = { ...progress.value, [entry.id]: percent }
        },
      })
      const model = await displayModelsStore.addDisplayModel(DisplayModelFormat.VRM, file, {
        catalogId: entry.id,
        sourceUrl: entry.sourceUrl,
      })
      progress.value = { ...progress.value, [entry.id]: 100 }
      return model
    }
    catch (error) {
      if (!controller.signal.aborted)
        errors.value = { ...errors.value, [entry.id]: errorMessageFrom(error) ?? 'falha desconhecida' }
      return undefined
    }
    finally {
      controllers.delete(entry.id)
      installingIds.value = installingIds.value.filter(id => id !== entry.id)
      const { [entry.id]: _progress, ...rest } = progress.value
      progress.value = rest
    }
  }

  return {
    catalog,
    installingIds,
    progress,
    errors,
    installedIds,
    isInstalled,
    isInstalling,
    install,
    cancelInstall,
    clearError,
  }
})
