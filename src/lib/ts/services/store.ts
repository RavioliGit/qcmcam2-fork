import { writable } from 'svelte/store'
import Group from '../models/group'
import type { Action, View } from '../models/navigation'
import QcmList from '../models/qcmsList'
import type Qcm from '../models/qcm'
import type Question from '../models/question'
import type Section from '../models/section'
import { emptyConfig, type Config } from '../models/config'
import { deepCopy } from './types'
import type InlineEditor from '../../js/ckeditor5/build/ckeditor'

export const currentView = writable<View>('home')
export const currentAction = writable<Action>('')
export const groups = writable<Group[]>([])
export const currentGroup = writable<Group | undefined>(undefined)
export const qcms = writable<QcmList>(new QcmList())
export const sections = writable<Section[]>([])
export const currentQcm = writable<Qcm | undefined>(undefined)
export const currentQcm2 = writable<Qcm | undefined>(undefined)
export const currentQuestions = writable<Question[]>([])
export const currentQuestions2 = writable<Question[]>([])
export const inlineEditors = writable<InlineEditor[]>([])
export const config = writable<Config>(deepCopy(emptyConfig))
// Passe à true quand App.svelte a fini de lire la config en base (Dexie, donc
// asynchrone) : jusque-là $config ne contient que emptyConfig. Les composants
// qui restaurent des réglages dans le DOM au montage (ShowSettings.svelte)
// doivent attendre ce signal, sinon ils appliquent les valeurs par défaut.
// Passe aussi à true s'il n'y a rien à charger (pas de config en base, stockage
// indisponible, erreur de lecture) : le signal veut dire "$config est stable".
export const settingsLoaded = writable<boolean>(false)
export const tictoc = writable<Array<number | null>>([null, null])
// id de session à ouvrir directement dans Stats.svelte au prochain montage -
// posé par Show.svelte (bouton "Voir les scores" sur la diapo FIN), lu puis
// remis à undefined par Stats.svelte dès consommation (aucun autre view/action
// ne transporte de payload arbitraire, cf goToView() qui ne prend que
// destinationView/destinationAction)
export const pendingStatsSessionId = writable<number | undefined>(undefined)
