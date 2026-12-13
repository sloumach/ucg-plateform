import { describe, expect, it } from 'vitest'
import { englishMessages } from './en'
import { frenchMessages, t, type TranslationKey } from './fr'

describe('traductions françaises', () => {
  it('remplace toutes les variables d un message', () => {
    expect(
      t('system.operational', {
        name: 'UCG Platform',
        version: 'v1',
      }),
    ).toBe('UCG Platform v1 opérationnelle')
  })
})

describe('English translations', () => {
  it('preserves the variables in each French message', () => {
    const variables = (message: string) => [...message.matchAll(/(?<![\w/]):[a-zA-Z_][\w]*/g)].map((match) => match[0]).sort()
    const mismatched = (Object.keys(frenchMessages) as TranslationKey[]).filter((key) =>
      variables(frenchMessages[key]).join() !== variables(englishMessages[key]).join(),
    )
    expect(mismatched).toEqual([])
  })
})
