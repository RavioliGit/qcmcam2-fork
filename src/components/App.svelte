<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { DEFAULT_VIEW, isAction, isView, type Action, type View } from '../lib/ts/models/navigation'
  import '../lib/js/katex/katex.min.css'
  import { config, currentAction, currentView, groups, qcms, sections } from '../lib/ts/services/store'
  import Header from './header/Header.svelte'
  import Home from './home/Home.svelte'
  import QCM from './qcm/QCM.svelte'
  import GroupComponent from './group/Group.svelte'
  import Marker from './marker/Marker.svelte'
  import About from './about/About.svelte'
  import Stats from './stats/Stats.svelte'
  import Show from './show/Show.svelte'
  import Library from './library/Library.svelte'
  import Scan from './scan/Scan.svelte'
  import storage, { type StoreData, type StoreQcms, type SerializableGroup } from '../lib/ts/services/storage'
  import Group from '../lib/ts/models/group'
  import QcmsList, { type entry } from '../lib/ts/models/qcmsList.js'
  import Section from '../lib/ts/models/section'
  import language from '../lib/ts/services/language'
  import { saveSettings } from '../lib/ts/services/settings'
  import { updateColors } from '../lib/ts/services/colors'
  import type { Config } from '../lib/ts/models/config'
  import { setQCMQuestionFontSize, setQuestionFontSize } from '../lib/ts/services/qcm'

  onMount(() => {
    language.getNavigatorLanguage()
    updateDataFromStorage()
    updateParams()
    addEventListener('popstate', updateParams)
  })

  onDestroy(() => {
    removeEventListener('popstate', updateParams)
  })

  window.onresize = () => { setQuestionFontSize(); setQCMQuestionFontSize() }

  // Forme réellement renvoyée par Dexie pour un enregistrement de qcm : un
  // objet simple avec les mêmes champs privés que Qcm, sans ses méthodes/
  // accesseurs (voir CLAUDE.md, section "remake()").
  interface RawQcmData {
    _id: number
    _name: string
    _questionsList: number[]
    _sectionId: number
    _type: 'qcmcam1' | 'markdown' | 'qcmcam2'
  }

  function updateDataFromStorage () {
    if (storage.isAvailable()) {
      storage.db.store_groups.toArray()
        .then(async (result: Array<{ uid?: number, data: SerializableGroup }>) => {
          result.forEach((element: { uid?: number, data: SerializableGroup }) => {
            Group.remake(element.data, element.uid).then((group: Group) => {
              $groups.push(group)
              $groups = $groups
            }).catch(() => { console.log('Pb de chargement des groupes', element.uid) })
          })
        })
        .catch(() => {
          console.log('Pb de chargement des groupes')
        })

      const lesqcms: entry[] = []
      // check if all QCM are in the list
      storage.db.store_qcms.each((item: StoreQcms) => {
        // create qcm ids list from qcms.list
        const data = item.data as unknown as RawQcmData
        lesqcms.push([data._id, data._name, data._questionsList[0], data._questionsList.length, data._sectionId ?? 0, data._type ?? 'qcmcam2'])
      }).then(() => {
        $qcms.list = lesqcms
      })

      storage.db.store_sections.toArray()
        .then((result: Array<{ uid?: number, data: Section }>) => {
          $sections = result.map((element: { uid?: number, data: Section }) => Section.remake(element.data, element.uid))
        })
        .catch(() => {
          console.log('Pb de chargement des sections')
        })

      storage.db.store_settings.get('config')
        .then((item: { data: Config } | undefined) => {
          if (item === undefined) {
            console.log('Pas de config dans la base')
            return
          }
          restoreSettings(item.data)
        })
        .catch(() => {
          console.log('Pas de config dans la base')
        })
    }
  }

  function restoreSettings (settings: Config) {
    if (settings.changeOpinion !== undefined) {
      $config.changeOpinion = settings.changeOpinion
    }
    if (settings.scanAutoStop !== undefined) {
      $config.scanAutoStop = settings.scanAutoStop
    }
    if (settings.startMessage !== undefined) {
      $config.startMessage = settings.startMessage
    }
    if (settings.language !== undefined) {
      $config.language = settings.language
      // refresh page
      language.setLanguage(settings.language)
      saveSettings()
    }
    if (settings.defaultColors !== undefined) {
      $config.defaultColors = settings.defaultColors
      updateColors()
    }
  }

  function updateParams () {
    const url = new URL(window.location.href)
    const selectedView = url.searchParams.get('view')
    const selectedAction = url.searchParams.get('action')
    let newView: View = DEFAULT_VIEW
    let newAction: Action = ''
    if (isView(selectedView)) {
      newView = selectedView
    }
    if (isAction(selectedAction)) {
      newAction = selectedAction
    }
    if (newView !== $currentView) currentView.set(newView)
    if (newAction !== $currentAction) currentAction.set(newAction)
  }

</script>

{#if $currentView === 'scan'}
  <!-- Page téléphone du scan par smartphone (docs/specs/webrtc-remote-scan.md) :
       plein écran, pensée mobile, sans le nav bar de l'appli — le professeur n'y
       accède jamais lui-même, seul un élève/le prof en scannant le QR y arrive. -->
  <Scan />
{:else}
  <Header />
  {#if $currentView === 'qcm'}
    <QCM />
  {:else if $currentView === 'group'}
    <GroupComponent />
  {:else if $currentView === 'stats'}
    <Stats />
  {:else if $currentView === 'show'}
    <Show />
  {:else if $currentView === 'marker'}
    <Marker />
  {:else if $currentView === 'about'}
    <About />
  {:else if $currentView === 'library'}
    <Library />
  {:else}
    <Home />
  {/if}
{/if}
