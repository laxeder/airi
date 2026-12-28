import { describe, expect, it } from 'vitest'

import { normalizeToken, tokensMatch } from './index'

describe('integration webhook auth', () => {
  it('trims tokens and compares them in constant time', () => {
    expect(normalizeToken('  abc  ')).toBe('abc')
    expect(normalizeToken(undefined)).toBe('')
    expect(tokensMatch('secret-token', 'secret-token')).toBe(true)
    expect(tokensMatch('secret-token', 'secret-tokeN')).toBe(false)
    expect(tokensMatch('secret-token', 'short')).toBe(false)
    expect(tokensMatch('', '')).toBe(false)
  })
})
