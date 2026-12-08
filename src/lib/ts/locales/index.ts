// Fusionne les dictionnaires par domaine (un fichier par domaine x langue,
// voir docs/specs/i18n.md) en un seul dictionnaire plat par langue,
// consommé par services/i18n.ts.
import type { Locale, Dictionary } from './types'

import header_fr from './header/fr'
import header_en from './header/en'
import header_de from './header/de'
import header_it from './header/it'
import header_es from './header/es'

import qcm_fr from './qcm/fr'
import qcm_en from './qcm/en'
import qcm_de from './qcm/de'
import qcm_it from './qcm/it'
import qcm_es from './qcm/es'

import group_fr from './group/fr'
import group_en from './group/en'
import group_de from './group/de'
import group_it from './group/it'
import group_es from './group/es'

import show_fr from './show/fr'
import show_en from './show/en'
import show_de from './show/de'
import show_it from './show/it'
import show_es from './show/es'

import stats_fr from './stats/fr'
import stats_en from './stats/en'
import stats_de from './stats/de'
import stats_it from './stats/it'
import stats_es from './stats/es'

import library_fr from './library/fr'
import library_en from './library/en'
import library_de from './library/de'
import library_it from './library/it'
import library_es from './library/es'

import eleve_fr from './eleve/fr'
import eleve_en from './eleve/en'
import eleve_de from './eleve/de'
import eleve_it from './eleve/it'
import eleve_es from './eleve/es'

import anonyme_fr from './anonyme/fr'
import anonyme_en from './anonyme/en'
import anonyme_de from './anonyme/de'
import anonyme_it from './anonyme/it'
import anonyme_es from './anonyme/es'

// [fork Primaria] textes ajoutés par le fork (de/it retombent sur l'anglais)
import fork_fr from './fork/fr'
import fork_en from './fork/en'
import fork_es from './fork/es'

export const dictionaries: Record<Locale, Dictionary> = {
  fr: { ...header_fr, ...qcm_fr, ...group_fr, ...show_fr, ...stats_fr, ...library_fr, ...eleve_fr, ...anonyme_fr, ...fork_fr },
  en: { ...header_en, ...qcm_en, ...group_en, ...show_en, ...stats_en, ...library_en, ...eleve_en, ...anonyme_en, ...fork_en },
  de: { ...header_de, ...qcm_de, ...group_de, ...show_de, ...stats_de, ...library_de, ...eleve_de, ...anonyme_de, ...fork_en },
  it: { ...header_it, ...qcm_it, ...group_it, ...show_it, ...stats_it, ...library_it, ...eleve_it, ...anonyme_it, ...fork_en },
  es: { ...header_es, ...qcm_es, ...group_es, ...show_es, ...stats_es, ...library_es, ...eleve_es, ...anonyme_es, ...fork_es }
}
