import type { ContextMessage } from '../../../types/chat'
import type { useAuthStore } from '../../auth'

import { ContextUpdateStrategy } from '@proj-airi/server-sdk'
import { getPromptText } from '@proj-airi/stage-shared/prompts'
import { nanoid } from 'nanoid'

/**
 * Reads the current account for each model request, without network access.
 * Signed-out requests have no account context. The caller must not persist this snapshot.
 */
export function createUserAccountContext(auth: Pick<ReturnType<typeof useAuthStore>, 'user' | 'isAuthenticated'>): ContextMessage | null {
  if (!auth.isAuthenticated || !auth.user)
    return null

  const contextId = 'system:user-account'
  const text = getPromptText('context.user-account', { name: JSON.stringify(auth.user.name) })
  if (text.trim().length === 0)
    return null

  return {
    id: nanoid(),
    contextId,
    strategy: ContextUpdateStrategy.ReplaceSelf,
    metadata: { source: { id: contextId } },
    text,
    createdAt: Date.now(),
  }
}
