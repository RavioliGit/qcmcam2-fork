// Types partagés par tout le système d'i18n — voir docs/specs/i18n.md.
// Store maison minimal (pas de svelte-i18n) : la moitié des chaînes à
// traduire vivent dans des modules .ts purs (services Nextcloud, modèles),
// hors de tout contexte de composant Svelte, d'où le choix d'une fonction
// t() synchrone important sa langue courante d'une variable de module
// plutôt que d'un contexte réactif Svelte only.
export type Locale = 'fr' | 'en' | 'de' | 'it' | 'es'

export const LOCALES: Array<{ code: Locale, name: string }> = [
  { code: 'fr', name: '🇫🇷 Français' },
  { code: 'en', name: '🇬🇧 English' },
  { code: 'de', name: '🇩🇪 Deutsch' },
  { code: 'it', name: '🇮🇹 Italiano' },
  { code: 'es', name: '🇪🇸 Español' }
]

export type Dictionary = Record<string, string>
