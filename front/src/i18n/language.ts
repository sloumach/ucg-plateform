export type Language = 'fr' | 'en'

const preferenceKey = 'ucg:language'

function isLanguage(value: string | null): value is Language {
  return value === 'fr' || value === 'en'
}

export function getLanguage(): Language {
  if (typeof window === 'undefined') return 'fr'

  const linkLanguage = new URLSearchParams(window.location.search).get('lang')
  if (isLanguage(linkLanguage)) return linkLanguage

  try {
    const saved = window.localStorage.getItem(preferenceKey)
    return isLanguage(saved) ? saved : 'fr'
  } catch {
    return 'fr'
  }
}

export function changeLanguage(language: Language): void {
  if (language === getLanguage()) return

  const url = new URL(window.location.href)
  try {
    window.localStorage.setItem(preferenceKey, language)
    url.searchParams.delete('lang')
  } catch {
    url.searchParams.set('lang', language)
  }

  window.history.replaceState(window.history.state, '', url)
  window.location.reload()
}

export function getFormatLocale(): 'fr-FR' | 'en-GB' {
  return getLanguage() === 'en' ? 'en-GB' : 'fr-FR'
}
