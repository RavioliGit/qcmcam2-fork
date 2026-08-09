// Astuce « ajoutez cette page à votre écran d'accueil » des pages smartphone
// (Scan.svelte du diaporama, AnonymeScanSetup.svelte du sondage anonyme).
//
// Pas de manifeste PWA ni de service worker (retirés : peu d'intérêt pour une
// appli entièrement dépendante du réseau, cf. index.html) — donc pas de bouton
// « installer » programmable (beforeinstallprompt exige un manifeste). Ces
// pages se contentent du mécanisme natif iOS/Android (Partager > Sur l'écran
// d'accueil / menu ⋮ > Ajouter à l'écran d'accueil), qui n'a besoin que des
// balises <meta apple-mobile-web-app-*> + apple-touch-icon déjà présentes dans
// index.html et anonyme-scan.html.
//
// Module partagé entre l'appli enseignant et le bundle anonyme-scan : aucune
// dépendance à store.ts/storage.ts, seul i18n est tiré (cf. CLAUDE.md, règle
// des pages secondaires).
import { t } from './i18n'

/**
 * true si la page tourne déjà depuis un raccourci d'écran d'accueil : inutile
 * alors d'inviter à en créer un. `navigator.standalone` est le pendant iOS
 * (Safari n'implémente pas display-mode: standalone dans tous les cas).
 */
export function isLaunchedFromHomeScreen (): boolean {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
}

/**
 * Chemin de menu à suivre, différent sur chacune des deux plateformes
 * réellement visées ; texte générique ailleurs (ordinateur de bureau).
 */
export function shortcutInstructions (): string {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua)) {
    return t('scan.shortcut.ios')
  }
  if (/Android/.test(ua)) {
    return t('scan.shortcut.android')
  }
  return t('scan.shortcut.generic')
}
