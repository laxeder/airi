import type { ContextMessage } from '../../../types/chat'

import { ContextUpdateStrategy } from '@proj-airi/server-sdk'
import { getPromptText } from '@proj-airi/stage-shared/prompts'
import { nanoid } from 'nanoid'

import { useMinecraftStore } from '../../modules/gaming-minecraft'

const MINECRAFT_CONTEXT_ID = 'system:minecraft-integration'

export function createMinecraftContext(): ContextMessage | null {
  const minecraftStore = useMinecraftStore()
  minecraftStore.initialize()

  if (!minecraftStore.configured)
    return null

  const serviceStatus = minecraftStore.serviceConnected ? 'online' : 'offline'
  const runtimeContextText = minecraftStore.latestRuntimeContextText.trim()
  const text = getPromptText('context.minecraft', {
    status: serviceStatus,
    runtimeContext: runtimeContextText
      ? getPromptText('context.minecraft.runtime', { runtimeContext: runtimeContextText })
      : getPromptText('context.minecraft.no-runtime'),
    actionRule: getPromptText(serviceStatus === 'online' ? 'context.minecraft.online-rule' : 'context.minecraft.offline-rule'),
  })
  if (text.trim().length === 0)
    return null

  return {
    id: nanoid(),
    contextId: MINECRAFT_CONTEXT_ID,
    strategy: ContextUpdateStrategy.ReplaceSelf,
    text,
    createdAt: Date.now(),
  }
}
