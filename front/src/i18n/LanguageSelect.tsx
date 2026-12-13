import { t } from './fr'
import { changeLanguage, getLanguage } from './language'

export function LanguageSelect() {
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      <span>{t('language.label')}</span>
      <select className="rounded-lg border border-white/20 bg-slate-900 px-2 py-1 text-slate-100" value={getLanguage()} onChange={(event) => {
        const language = event.currentTarget.value
        if (language === 'fr' || language === 'en') changeLanguage(language)
      }}>
        <option value="fr" lang="fr">Français</option>
        <option value="en" lang="en">English</option>
      </select>
    </label>
  )
}
