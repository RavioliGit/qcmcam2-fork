// Internationalisation — store maison minimal, voir docs/specs/i18n.md.
// Remplace l'ancien src/lib/ts/services/language.ts (mort : basé sur
// document.querySelectorAll('[data-translate]'), jamais câblé dans les
// templates Svelte actuels).
import { writable, get } from 'svelte/store'
import { dictionaries } from '../locales'
import { LOCALES, type Locale } from '../locales/types'

export { LOCALES, type Locale }

export const currentLocale = writable<Locale>('fr')

// Langue du navigateur, repliée sur 'fr' si non couverte — remplace le
// rejet par alert() de l'ancien language.ts, qui bloquait silencieusement
// toute langue hors liste au lieu de replier proprement.
export function detectLocale (): Locale {
  const navLang = (navigator.language ?? 'fr').slice(0, 2).toLowerCase()
  const match = LOCALES.find((l) => l.code === navLang)
  return match?.code ?? 'fr'
}

export function setLocale (locale: Locale): void {
  currentLocale.set(locale)
  document.documentElement.lang = locale
}

// Synchrone et importable partout (composants ET modules .ts purs, ex.
// nextcloudClient.ts/group.ts) : lit la langue courante via get() plutôt
// que de dépendre d'un contexte de composant Svelte. Toute clé absente
// d'une langue retombe sur le français, jamais de clé brute affichée.
//
// Convention de réactivité : t() lit currentLocale au moment de l'appel,
// donc {t('cle')} seul dans un template ne se ré-affiche PAS tout seul au
// changement de langue (aucune dépendance Svelte détectée). Chaque
// composant traduit enveloppe son gabarit racine dans
// {#key $currentLocale}...{/key} pour forcer le nouveau rendu (toutes les
// clés se ré-évaluent alors, y compris dans les attributs/alert()) — plus
// simple et uniforme que de traquer $currentLocale à chaque appel de t().
export function t (key: string, params?: Record<string, string | number>): string {
  const locale = get(currentLocale)
  let text = dictionaries[locale][key] ?? dictionaries.fr[key] ?? key
  if (params !== undefined) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value))
    }
  }
  return text
}
