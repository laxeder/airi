import type { WhatsAppHistoryMessage } from './types'

export type IncomingMessageType = 'text' | 'audio' | 'image' | 'document' | 'video' | 'location' | 'contact' | 'unknown'

export interface NormalizedIncomingMessage {
  chatId: string
  chatName: string
  isGroup: boolean
  senderId: string
  senderName: string
  messageId: string
  type: IncomingMessageType
  text: string
  mediaUrl: string
  mediaBase64: string
  mediaMimeType: string
  fileName: string
  mentions: string[]
  ownerName: string
  fromMe: boolean
  timestamp?: string
  recentMessages: WhatsAppHistoryMessage[]
  raw: unknown
}

type UnknownRecord = Record<string, unknown>

function asRecord(value: unknown): UnknownRecord | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as UnknownRecord : undefined
}

function textOf(value: unknown): string {
  if (typeof value === 'string')
    return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value)
  return ''
}

function firstText(...values: unknown[]): string {
  for (const value of values) {
    const text = textOf(value)
    if (text)
      return text
  }
  return ''
}

function boolOf(value: unknown): boolean {
  if (typeof value === 'boolean')
    return value
  if (typeof value === 'string')
    return ['true', '1', 'yes', 'sim'].includes(value.trim().toLowerCase())
  return false
}

function getPath(record: UnknownRecord | undefined, path: string[]): unknown {
  let current: unknown = record
  for (const segment of path) {
    const target = asRecord(current)
    if (!target)
      return undefined
    current = target[segment]
  }
  return current
}

function firstPath(roots: UnknownRecord[], paths: string[][]): string {
  for (const path of paths) {
    for (const root of roots) {
      const value = getPath(root, path)
      const text = textOf(value)
      if (text)
        return text
    }
  }
  return ''
}

function firstValue(roots: UnknownRecord[], paths: string[][]): unknown {
  for (const path of paths) {
    for (const root of roots) {
      const value = getPath(root, path)
      if (value !== undefined && value !== null && value !== '')
        return value
    }
  }
  return undefined
}

function extractMentions(roots: UnknownRecord[]): string[] {
  const paths = [
    ['mentions'],
    ['mentionedIds'],
    ['mentioned'],
    ['data', 'mentions'],
    ['payload', 'mentions'],
    ['data', 'message', 'extendedTextMessage', 'contextInfo', 'mentionedJid'],
    ['data', 'message', 'contextInfo', 'mentionedJid'],
    ['message', 'extendedTextMessage', 'contextInfo', 'mentionedJid'],
    ['contextInfo', 'mentionedJid'],
  ]
  const result = new Set<string>()
  for (const root of roots) {
    for (const path of paths) {
      const value = getPath(root, path)
      if (!Array.isArray(value))
        continue
      for (const entry of value) {
        if (typeof entry === 'string') {
          if (entry.trim())
            result.add(entry.trim())
        }
        else {
          const record = asRecord(entry)
          const id = firstText(record?.id, record?.jid, record?.number, record?.phone)
          if (id)
            result.add(id)
        }
      }
    }
  }
  return [...result]
}

function normalizeType(explicit: string, message: UnknownRecord | undefined, roots: UnknownRecord[]): IncomingMessageType {
  const value = explicit.toLowerCase()
  if (value.includes('audio') || value.includes('ptt') || value.includes('voice'))
    return 'audio'
  if (value.includes('image') || value.includes('sticker') || value.includes('photo'))
    return 'image'
  if (value.includes('document') || value.includes('file') || value.includes('pdf'))
    return 'document'
  if (value.includes('video'))
    return 'video'
  if (value.includes('location'))
    return 'location'
  if (value.includes('contact'))
    return 'contact'
  if (value.includes('text') || value.includes('chat') || value.includes('conversation') || value.includes('message'))
    return 'text'

  if (message) {
    if (message.audioMessage || message.audio)
      return 'audio'
    if (message.imageMessage || message.image || message.stickerMessage)
      return 'image'
    if (message.documentMessage || message.document)
      return 'document'
    if (message.videoMessage || message.video)
      return 'video'
  }

  for (const root of roots) {
    if (root.audio || root.audioMessage)
      return 'audio'
    if (root.image || root.imageMessage)
      return 'image'
    if (root.document || root.documentMessage)
      return 'document'
    if (root.video || root.videoMessage)
      return 'video'
  }
  return 'text'
}

function mediaUrlOf(roots: UnknownRecord[], message: UnknownRecord | undefined): string {
  const paths = [
    ['mediaUrl'],
    ['mediaURL'],
    ['media', 'url'],
    ['media', 'link'],
    ['fileUrl'],
    ['fileURL'],
    ['attachment', 'url'],
    ['data', 'mediaUrl'],
    ['data', 'media', 'url'],
    ['payload', 'mediaUrl'],
    ['payload', 'media', 'url'],
    ['data', 'message', 'mediaUrl'],
  ]
  const direct = firstPath(roots, paths)
  if (direct)
    return direct

  if (message) {
    for (const key of ['audioMessage', 'imageMessage', 'documentMessage', 'videoMessage', 'stickerMessage']) {
      const part = asRecord(message[key])
      const url = firstText(part?.url, part?.mediaUrl, part?.link)
      if (url)
        return url
    }
  }
  return firstPath(roots, [['url']])
}

function base64Of(roots: UnknownRecord[], message: UnknownRecord | undefined): string {
  const paths = [
    ['mediaBase64'],
    ['base64'],
    ['media', 'base64'],
    ['data', 'mediaBase64'],
    ['data', 'media', 'base64'],
    ['payload', 'mediaBase64'],
    ['payload', 'media', 'base64'],
    ['data', 'base64'],
  ]
  const direct = firstPath(roots, paths)
  if (direct)
    return direct
  if (message) {
    for (const key of ['audioMessage', 'imageMessage', 'documentMessage', 'videoMessage']) {
      const part = asRecord(message[key])
      const data = firstText(part?.base64, part?.data)
      if (data)
        return data
    }
  }
  return ''
}

function mimeOf(roots: UnknownRecord[], message: UnknownRecord | undefined): string {
  const paths = [
    ['mediaMimeType'],
    ['mimeType'],
    ['mimetype'],
    ['media', 'mimeType'],
    ['media', 'mimetype'],
    ['data', 'mimetype'],
    ['data', 'media', 'mimeType'],
    ['payload', 'mimetype'],
  ]
  const direct = firstPath(roots, paths)
  if (direct)
    return direct
  if (message) {
    for (const key of ['audioMessage', 'imageMessage', 'documentMessage', 'videoMessage']) {
      const part = asRecord(message[key])
      const mime = firstText(part?.mimetype, part?.mimeType)
      if (mime)
        return mime
    }
  }
  return ''
}

function fileNameOf(roots: UnknownRecord[], message: UnknownRecord | undefined): string {
  const direct = firstPath(roots, [
    ['fileName'],
    ['filename'],
    ['media', 'fileName'],
    ['media', 'filename'],
    ['document', 'fileName'],
    ['attachment', 'name'],
    ['data', 'fileName'],
    ['payload', 'fileName'],
  ])
  if (direct)
    return direct
  if (message) {
    for (const key of ['documentMessage', 'audioMessage', 'imageMessage', 'videoMessage']) {
      const part = asRecord(message[key])
      const name = firstText(part?.fileName, part?.filename)
      if (name)
        return name
    }
  }
  return ''
}

function timestampOf(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '')
    return undefined
  if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value.trim()))) {
    const raw = Number(value)
    if (!Number.isFinite(raw))
      return undefined
    const milliseconds = raw < 1_000_000_000_000 ? raw * 1000 : raw
    const date = new Date(milliseconds)
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
  }
  if (typeof value === 'string') {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
  }
  return undefined
}

function normalizeHistoryMessage(candidate: unknown): WhatsAppHistoryMessage | undefined {
  const record = asRecord(candidate)
  if (!record)
    return undefined
  const fromMe = boolOf(record.fromMe)
  const type = firstText(record.type, record.messageType).toLowerCase() || 'text'
  const text = firstText(record.text, record.body, record.content, record.caption)
  const senderName = firstPath([record], [['senderName'], ['sender', 'name'], ['authorName'], ['pushName']])
    || firstText(record.sender)
    || (fromMe ? 'Dono' : 'Remetente')
  const timestamp = timestampOf(firstValue([record], [['timestamp'], ['time']]))
  const messageId = firstText(record.messageId, record.id)
  return {
    ...(messageId ? { messageId } : {}),
    senderName,
    fromMe,
    type,
    text,
    ...(timestamp ? { timestamp } : {}),
  }
}

function recentMessagesOf(roots: UnknownRecord[]): WhatsAppHistoryMessage[] {
  const paths = [
    ['recentMessages'],
    ['history'],
    ['recent'],
    ['data', 'recentMessages'],
    ['payload', 'recentMessages'],
    ['data', 'history'],
    ['payload', 'history'],
  ]
  for (const path of paths) {
    for (const root of roots) {
      const value = getPath(root, path)
      if (!Array.isArray(value))
        continue
      const items = value
        .map(normalizeHistoryMessage)
        .filter((item): item is WhatsAppHistoryMessage => Boolean(item))
      if (items.length)
        return items.slice(-20)
    }
  }
  return []
}

function normalizeOne(candidate: unknown, wrapper?: UnknownRecord): NormalizedIncomingMessage {
  const root = asRecord(candidate) ?? {}
  const wrapperRoot = wrapper ?? {}
  const data = asRecord(root.data) ?? root
  const payloadRoot = asRecord(root.payload) ?? data
  const dataPayload = asRecord(data.payload)
  const message = asRecord(data.message) ?? asRecord(payloadRoot.message) ?? asRecord(root.message) ?? asRecord(dataPayload?.message)
  const roots = [root, data, payloadRoot, wrapperRoot, ...(dataPayload ? [dataPayload] : [])]

  const key = asRecord(data.key)
  const chatObject = asRecord(firstValue(roots, [['chat']])) ?? asRecord(data.chat) ?? asRecord(payloadRoot.chat)
  const chatId = firstText(
    firstValue(roots, [['chatId'], ['chatID'], ['chat', 'id'], ['chat', '_serialized'], ['chat', 'jid'], ['conversationId'], ['remoteJid']]),
    key?.remoteJid,
    data.from,
    data.to,
    payloadRoot.from,
    payloadRoot.chatId,
    payloadRoot.peer,
    root.from,
    root.to,
    chatObject?.id,
    chatObject?._serialized,
    chatObject?.jid,
  )
  const chatName = firstPath(roots, [
    ['chatName'],
    ['chat', 'name'],
    ['chat', 'title'],
    ['groupName'],
    ['group', 'name'],
    ['subject'],
    ['data', 'chatName'],
    ['payload', 'chatName'],
  ]) || firstText(chatObject?.name, chatObject?.title)

  const senderObject = asRecord(firstValue(roots, [['sender']])) ?? asRecord(data.sender) ?? asRecord(payloadRoot.sender)
  const senderId = firstText(
    firstValue(roots, [['senderId'], ['authorId'], ['author'], ['participant'], ['from']]),
    senderObject?.id,
    senderObject?.jid,
    key?.participant,
    data.participant,
    data.author,
    payloadRoot.author,
    payloadRoot.from,
    data.from,
  )
  const senderName = firstPath(roots, [
    ['senderName'],
    ['sender', 'name'],
    ['pushName'],
    ['notifyName'],
    ['authorName'],
    ['data', 'pushName'],
    ['payload', 'senderName'],
    ['payload', 'pushName'],
    ['_data', 'notifyName'],
  ]) || firstText(senderObject?.name, senderObject?.pushName)

  const messageObject = asRecord(key?.id) ?? asRecord(firstValue(roots, [['messageId'], ['id']])) ?? asRecord(payloadRoot.id)
  const messageId = firstText(
    firstValue(roots, [['messageId'], ['message', 'id'], ['data', 'key', 'id'], ['payload', 'id']]),
    key?.id,
    data.id,
    payloadRoot.id,
    messageObject?._serialized,
    messageObject?.id,
  )

  const explicitType = firstPath(roots, [
    ['type'],
    ['messageType'],
    ['mediaType'],
    ['data', 'messageType'],
    ['payload', 'type'],
  ])
  const type = normalizeType(explicitType, message, roots)

  const fromMe = boolOf(firstValue(roots, [['fromMe'], ['data', 'key', 'fromMe'], ['payload', 'fromMe']]))
  const text = firstPath(roots, [
    ['text'],
    ['body'],
    ['conversation'],
    ['caption'],
    ['message'],
    ['data', 'text'],
    ['data', 'body'],
    ['data', 'message', 'conversation'],
    ['data', 'message', 'extendedTextMessage', 'text'],
    ['data', 'message', 'imageMessage', 'caption'],
    ['data', 'message', 'videoMessage', 'caption'],
    ['data', 'message', 'documentMessage', 'caption'],
    ['payload', 'text'],
    ['payload', 'body'],
    ['message', 'text'],
    ['message', 'conversation'],
    ['message', 'extendedTextMessage', 'text'],
  ]) || firstText(
    asRecord(message?.conversation),
    asRecord(message?.extendedTextMessage)?.text,
    asRecord(message?.imageMessage)?.caption,
    asRecord(message?.videoMessage)?.caption,
    asRecord(message?.documentMessage)?.caption,
  )

  const isGroup = boolOf(firstValue(roots, [['isGroup'], ['data', 'isGroup'], ['payload', 'isGroup']]))
    || chatId.endsWith('@g.us')
    || firstText(chatObject?.type).toLowerCase() === 'group'
    || Boolean(key?.participant)

  const mediaUrl = mediaUrlOf(roots, message)
  const mediaBase64 = base64Of(roots, message)
  const mediaMimeType = mimeOf(roots, message)
  const fileName = fileNameOf(roots, message)
  const ownerName = firstPath(roots, [
    ['ownerName'],
    ['owner', 'name'],
    ['data', 'ownerName'],
    ['payload', 'ownerName'],
  ])
  const timestamp = timestampOf(firstValue(roots, [
    ['timestamp'],
    ['messageTimestamp'],
    ['data', 'messageTimestamp'],
    ['data', 'timestamp'],
    ['payload', 'timestamp'],
  ]))

  return {
    chatId: chatId || 'unknown',
    chatName: chatName || (isGroup ? 'Grupo' : 'Contato'),
    isGroup,
    senderId,
    senderName: senderName || 'Remetente',
    messageId,
    type,
    text,
    mediaUrl,
    mediaBase64,
    mediaMimeType,
    fileName,
    mentions: extractMentions(roots),
    ownerName,
    fromMe,
    timestamp,
    recentMessages: recentMessagesOf(roots),
    raw: candidate,
  }
}

/**
 * Normalizes the common WhatsApp bridge shapes and generic webhook payloads into one message record.
 * A payload with `messages` or `data` arrays yields one record per item; any other object yields one record.
 */
export function normalizeWebhookPayload(payload: unknown): NormalizedIncomingMessage[] {
  if (Array.isArray(payload))
    return payload.flatMap(item => normalizeWebhookPayload(item))

  const record = asRecord(payload)
  if (!record)
    return []

  const data = asRecord(record.data)
  const payloadRoot = asRecord(record.payload)
  const messages = Array.isArray(record.messages)
    ? record.messages
    : Array.isArray(data?.messages)
      ? data.messages
      : Array.isArray(record.data)
        ? record.data as unknown[]
        : Array.isArray(payloadRoot?.messages)
          ? payloadRoot.messages
          : undefined

  if (messages)
    return messages.map(item => normalizeOne(item, record))

  const nested = data && Array.isArray(data.data) ? data.data : undefined
  if (nested)
    return nested.map(item => normalizeOne(item, record))

  return [normalizeOne(payload)]
}

export function isIgnoreOutput(text: string): boolean {
  const normalized = text.trim().replace(/^[*_`~[\]()]+|[*_`~[\]().!]+$/g, '').trim().toLowerCase()
  return normalized === 'ignorar' || normalized === 'ignore' || normalized.startsWith('ignorar ') || normalized.startsWith('ignore ')
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength)
    return text
  return `${text.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`
}
