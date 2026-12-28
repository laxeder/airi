import { describe, expect, it } from 'vitest'

import { isIgnoreOutput, normalizeWebhookPayload, truncateText } from './payload'

describe('whatsapp payload', () => {
  it('normalizes a simple message without exposing raw ids in display names', () => {
    const [message] = normalizeWebhookPayload({
      chatId: 'grupo-1@g.us',
      chatName: '',
      senderName: '',
      senderId: '5511888888888',
      messageId: 'abc',
      text: 'Oi, precisa revisar isso',
      timestamp: 1767225600,
    })

    expect(message).toMatchObject({
      chatId: 'grupo-1@g.us',
      chatName: 'Grupo',
      isGroup: true,
      senderName: 'Remetente',
      messageId: 'abc',
      type: 'text',
      text: 'Oi, precisa revisar isso',
      fromMe: false,
    })
    expect(message.timestamp).toBe('2026-01-01T00:00:00.000Z')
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

  it('normalizes recent conversation messages as context', () => {
    const [message] = normalizeWebhookPayload({
      chatId: 'grupo-1@g.us',
      chatName: 'Família',
      isGroup: true,
      senderName: 'Ana',
      ownerName: 'Alex Sandro',
      text: 'alex, você viu?',
      recentMessages: [
        { messageId: 'm1', senderName: 'Ana', fromMe: false, type: 'text', text: 'bom dia', timestamp: 1767225600 },
        { messageId: 'm2', senderName: 'Alex', fromMe: true, type: 'text', text: 'bom dia!', timestamp: 1767225660 },
      ],
    })

    expect(message.ownerName).toBe('Alex Sandro')
    expect(message.recentMessages).toEqual([
      { messageId: 'm1', senderName: 'Ana', fromMe: false, type: 'text', text: 'bom dia', timestamp: '2026-01-01T00:00:00.000Z' },
      { messageId: 'm2', senderName: 'Alex', fromMe: true, type: 'text', text: 'bom dia!', timestamp: '2026-01-01T00:01:00.000Z' },
    ])
  })

  it('recognizes ignore outputs and truncates long text', () => {
    expect(isIgnoreOutput('IGNORAR')).toBe(true)
    expect(isIgnoreOutput('[ignore]')).toBe(true)
    expect(isIgnoreOutput('**IGNORAR**')).toBe(true)
    expect(isIgnoreOutput('Alguém mencionou você no grupo')).toBe(false)
    expect(truncateText('abcdef', 4)).toBe('abc…')
  })
})
