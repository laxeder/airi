import { describe, expect, it } from 'vitest'

import {
  findChatRule,
  isChatAllowed,
  isIgnoreOutput,
  isOwnerMentioned,
  normalizeWebhookPayload,
  truncateText,
} from './payload'
import { DEFAULT_INTEGRATION_GENERAL_PROMPT, getIntegrationRecipe, INTEGRATION_RECIPES } from './recipes'

function integration(overrides: Record<string, unknown> = {}) {
  return {
    id: 'whatsapp-1',
    name: 'WhatsApp',
    kind: 'whatsapp' as const,
    enabled: true,
    token: 'token',
    recipeId: 'mention-watcher' as const,
    generalPrompt: DEFAULT_INTEGRATION_GENERAL_PROMPT,
    providerId: '',
    modelId: '',
    chatMode: 'all' as const,
    chats: [],
    ownerName: 'Laxe',
    ownerIds: '5511999999999',
    responseWebhookUrl: '',
    responseWebhookToken: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('integration payload', () => {
  it('normalizes a simple generic WhatsApp webhook', () => {
    const [message] = normalizeWebhookPayload({
      chatId: 'grupo-1@g.us',
      chatName: 'Grupo Teste',
      senderName: 'Maria',
      senderId: '5511888888888',
      messageId: 'abc',
      text: 'Oi @Laxe, precisa revisar isso',
      mentions: ['5511999999999'],
      timestamp: 1767225600,
    })

    expect(message).toMatchObject({
      chatId: 'grupo-1@g.us',
      chatName: 'Grupo Teste',
      isGroup: true,
      senderName: 'Maria',
      messageId: 'abc',
      type: 'text',
      text: 'Oi @Laxe, precisa revisar isso',
      fromMe: false,
    })
    expect(message.mentions).toEqual(['5511999999999'])
    expect(message.timestamp).toBe('2026-01-01T00:00:00.000Z')
    expect(isOwnerMentioned(integration(), message)).toBe(true)
  })

  it('reads the nested Evolution API messages.upsert shape', () => {
    const [message] = normalizeWebhookPayload({
      event: 'messages.upsert',
      instance: 'airi',
      data: {
        key: {
          remoteJid: 'grupo-2@g.us',
          fromMe: false,
          id: 'EVO-1',
          participant: '5511777777777@s.whatsapp.net',
        },
        pushName: 'João',
        messageType: 'conversation',
        message: {
          extendedTextMessage: {
            text: 'alguém viu isso?',
            contextInfo: { mentionedJid: ['5511999999999@s.whatsapp.net'] },
          },
        },
        messageTimestamp: 1767225600,
      },
    })

    expect(message.chatId).toBe('grupo-2@g.us')
    expect(message.senderName).toBe('João')
    expect(message.senderId).toBe('5511777777777@s.whatsapp.net')
    expect(message.messageId).toBe('EVO-1')
    expect(message.text).toBe('alguém viu isso?')
    expect(message.mentions).toEqual(['5511999999999@s.whatsapp.net'])
    expect(message.isGroup).toBe(true)
  })

  it('detects audio, image, and document media fields', () => {
    const [audio, image, document] = normalizeWebhookPayload({
      messages: [
        { chatId: 'c1', type: 'audio', mediaUrl: 'https://example.test/audio.ogg', mediaMimeType: 'audio/ogg' },
        { chatId: 'c1', type: 'image', caption: 'foto', mediaUrl: 'https://example.test/photo.jpg' },
        { chatId: 'c1', type: 'document', fileName: 'contrato.pdf', mediaBase64: 'SGVsbG8=' },
      ],
    })

    expect(audio?.type).toBe('audio')
    expect(audio?.mediaMimeType).toBe('audio/ogg')
    expect(image?.type).toBe('image')
    expect(image?.text).toBe('foto')
    expect(document?.type).toBe('document')
    expect(document?.fileName).toBe('contrato.pdf')
    expect(document?.mediaBase64).toBe('SGVsbG8=')
  })

  it('filters chats by the selected rule', () => {
    const config = integration({
      chatMode: 'selected',
      chats: [{ id: 'grupo-1@g.us', name: 'Grupo', selected: true, prompt: 'focar em menções' }],
    })

    expect(isChatAllowed(config, 'grupo-1@g.us')).toBe(true)
    expect(isChatAllowed(config, 'outro@g.us')).toBe(false)
    expect(findChatRule(config, 'grupo-1@g.us')?.prompt).toBe('focar em menções')
  })

  it('matches owner mentions by configured id or name', () => {
    const [byId, byText] = normalizeWebhookPayload({
      messages: [
        { chatId: 'c1', text: 'oi', mentions: ['5511999999999'] },
        { chatId: 'c1', text: 'ei Laxe, olha isso' },
      ],
    })
    expect(isOwnerMentioned(integration(), byId!)).toBe(true)
    expect(isOwnerMentioned(integration(), byText!)).toBe(true)
    expect(isOwnerMentioned(integration({ ownerName: 'Outro', ownerIds: '123' }), byText!)).toBe(false)
  })

  it('recognizes ignore outputs, truncates long text, and exposes built-in recipes', () => {
    expect(isIgnoreOutput('IGNORAR')).toBe(true)
    expect(isIgnoreOutput('[ignore]')).toBe(true)
    expect(isIgnoreOutput('**IGNORAR**')).toBe(true)
    expect(isIgnoreOutput('Alguém mencionou você no grupo')).toBe(false)
    expect(truncateText('abcdef', 4)).toBe('abc…')
    expect(INTEGRATION_RECIPES.length).toBeGreaterThanOrEqual(4)
    expect(getIntegrationRecipe('reply-helper').title).toContain('Sugerir')
    expect(getIntegrationRecipe('missing-id').id).toBe('mention-watcher')
  })
})
