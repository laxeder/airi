import type { StoredVoiceInterruption } from '../../types/chat-session'

import { getPromptText } from '@proj-airi/stage-shared/prompts'

/** A conversation keeps every interruption record, so the prompt describes only the last ones. */
const DESCRIBED_INTERRUPTIONS = 3

/** The UTF-8 size limit of the whole text. A `cause` has no length limit of its own. */
const MAX_PROMPT_BYTES = 2048

function describeInterruption({ cause, playback }: StoredVoiceInterruption) {
  const lastClip = playback.played.at(-1)
  return getPromptText('chat.interruption.item', {
    // The JSON quotes keep a line break in the cause from starting a new line of the prompt.
    cause: JSON.stringify(cause),
    status: playback.status,
    played: playback.played.length,
    lastClip: lastClip
      ? getPromptText('chat.interruption.last-clip', { ms: Math.round(lastClip.throughMs) })
      : '',
  })
}

export function composeInterruptionPrompt(records: readonly StoredVoiceInterruption[] | undefined): string {
  if (!records?.length)
    return ''

  const recent = records.slice(-DESCRIBED_INTERRUPTIONS)
  const omitted = records.length - recent.length
  const notice = getPromptText('chat.interruption.notice')
  const lines = [
    notice,
    getPromptText('chat.interruption.recent'),
    ...recent.map(describeInterruption),
  ].filter(line => line.trim().length > 0)
  if (omitted > 0)
    lines.push(getPromptText('chat.interruption.omitted', { count: omitted }))

  const nonEmptyLines = lines.filter(line => line.trim().length > 0)
  const summary = nonEmptyLines.join('\n')
  if (new TextEncoder().encode(summary).byteLength <= MAX_PROMPT_BYTES)
    return summary

  return [notice, getPromptText('chat.interruption.overflow', { count: records.length })]
    .filter(line => line.trim().length > 0)
    .join('\n')
}
