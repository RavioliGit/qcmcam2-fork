<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { DEFAULT_VIEW, isAction, isView, type Action, type View } from '../lib/ts/models/navigation'
  import '../lib/js/katex/katex.min.css'
  import { config, currentAction, currentView, groups, qcms, sections, settingsLoaded } from '../lib/ts/services/store'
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
  import Legal from './legal/Legal.svelte'
  import storage, { type StoreData, type StoreQcms, type SerializableGroup } from '../lib/ts/services/storage'
  import Group from '../lib/ts/models/group'
  import QcmsList, { type entry } from '../lib/ts/models/qcmsList.js'
  import Section from '../lib/ts/models/section'
  import { setLocale, detectLocale, type Locale } from '../lib/ts/services/i18n'
  import { updateColors } from '../lib/ts/services/colors'
  import type { Config } from '../lib/ts/models/config'
  import { setQCMQuestionFontSize, setQuestionFontSize } from '../lib/ts/services/qcm'
  import { isTimerMusicStyle } from '../lib/ts/services/forkTimer'

  onMount(() => {
    // [fork] la langue détectée est aussi reportée dans $config : sinon le premier
    // enregistrement d'un réglage figeait 'fr' (valeur par défaut d'emptyConfig)
    // et l'interface repassait en français au rechargement suivant.
    const detectedLocale = detectLocale()
    setLocale(detectedLocale)
    $config.language = detectedLocale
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
        // la clé Dexie (uid) fait foi, pas data._id : les enregistrements créés avant la
        // correction de Qcm.save() portent _id = 0 (add() clone avant l'attribution de l'id).
        // Prendre data._id y rendait les QCM insupprimables (delete(0) ne visait rien) : ils
        // disparaissaient de la liste puis réapparaissaient au rechargement.
        lesqcms.push([item.uid ?? data._id, data._name, data._questionsList[0], data._questionsList.length, data._sectionId ?? 0, data._type ?? 'qcmcam2'])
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
        .finally(() => {
          // $config ne bougera plus : les composants qui restaurent des réglages
          // dans le DOM peuvent le faire (cf. store.ts, settingsLoaded)
          $settingsLoaded = true
        })
    } else {
      $settingsLoaded = true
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
    if (settings.language !== undefined && settings.language !== '') {
      $config.language = settings.language
      setLocale(settings.language as Locale)
    }
    if (settings.defaultColors !== undefined) {
      $config.defaultColors = settings.defaultColors
      updateColors()
    }
    if (settings.defaultSlideTime !== undefined) {
      $config.defaultSlideTime = settings.defaultSlideTime
    }
    if (settings.katexSansSerif !== undefined) {
      $config.katexSansSerif = settings.katexSansSerif
    }
    // préférences d'affichage de la vue qcm (tri alphabétique, cartes/liste) : réglées
    // depuis QCMSelection et non depuis ModalSettings, mais persistées dans la même config
    if (settings.isAlphabeticallySorted !== undefined) {
      $config.isAlphabeticallySorted = settings.isAlphabeticallySorted
    }
    if (settings.isCardList !== undefined) {
      $config.isCardList = settings.isCardList
    }
    if (Array.isArray(settings.collapsedSections)) {
      $config.collapsedSections = settings.collapsedSections
    }
    // Réglages de l'écran de démarrage du diaporama (ShowSettings.svelte)
    if (settings.showMode !== undefined) $config.showMode = settings.showMode
    if (settings.showStartMode !== undefined) $config.showStartMode = settings.showStartMode
    if (settings.showCameraMode !== undefined) $config.showCameraMode = settings.showCameraMode
    if (settings.showCameraDeviceId !== undefined) $config.showCameraDeviceId = settings.showCameraDeviceId
    if (settings.showCameraResolution !== undefined) $config.showCameraResolution = settings.showCameraResolution
    if (settings.showSlidesMode !== undefined) $config.showSlidesMode = settings.showSlidesMode
    if (settings.showSlidesNumber !== undefined) $config.showSlidesNumber = settings.showSlidesNumber
    if (settings.showOrderQuestions !== undefined) $config.showOrderQuestions = settings.showOrderQuestions
    if (settings.showOrderAnswers !== undefined) $config.showOrderAnswers = settings.showOrderAnswers
    if (settings.showSlidesMode2 !== undefined) $config.showSlidesMode2 = settings.showSlidesMode2
    if (settings.showSlidesNumber2 !== undefined) $config.showSlidesNumber2 = settings.showSlidesNumber2
    if (settings.showOrderQuestions2 !== undefined) $config.showOrderQuestions2 = settings.showOrderQuestions2
    if (settings.showOrderAnswers2 !== undefined) $config.showOrderAnswers2 = settings.showOrderAnswers2
    if (settings.showDuelMode !== undefined) $config.showDuelMode = settings.showDuelMode
    if (settings.showDuelRelayDelay !== undefined) $config.showDuelRelayDelay = settings.showDuelRelayDelay
    // [fork Primaria] réglages d'apparence
    if (settings.forkSlideTheme === 'classic' || settings.forkSlideTheme === 'primaria') $config.forkSlideTheme = settings.forkSlideTheme
    if (typeof settings.forkSlideTextScale === 'number') $config.forkSlideTextScale = settings.forkSlideTextScale
    if (typeof settings.forkSlideDark === 'boolean') $config.forkSlideDark = settings.forkSlideDark
    if (typeof settings.forkSlideShapes === 'boolean' && settings.forkShapesV2 === true) $config.forkSlideShapes = settings.forkSlideShapes
    if (typeof settings.forkEditorDark === 'boolean') $config.forkEditorDark = settings.forkEditorDark
    if (typeof settings.forkDark === 'boolean') $config.forkDark = settings.forkDark
    if (typeof settings.forkResults === 'boolean') $config.forkResults = settings.forkResults
    if (typeof settings.forkAutoFraction === 'boolean') $config.forkAutoFraction = settings.forkAutoFraction
    if (typeof settings.forkTimerMusic === 'boolean') $config.forkTimerMusic = settings.forkTimerMusic
    if (isTimerMusicStyle(settings.forkTimerMusicStyle)) $config.forkTimerMusicStyle = settings.forkTimerMusicStyle
    if (typeof settings.forkTimeUpReveal === 'boolean') $config.forkTimeUpReveal = settings.forkTimeUpReveal
    if (typeof settings.forkVoteSound === 'boolean') $config.forkVoteSound = settings.forkVoteSound
    if (typeof settings.forkCalibration === 'boolean') $config.forkCalibration = settings.forkCalibration
  }

  // Détection conservatrice d'un téléphone (pointeur tactile primaire + écran
  // étroit) : ne doit jamais se déclencher sur un usage desktop/tablette légitime
  // de ?view=show (réglages denses avec plusieurs colonnes/listes multi-sélection,
  // pensés grand écran, cf ShowSettings.svelte) — une tablette (iPad compris, aussi
  // à pointeur "coarse") reste ≥768px de large même en portrait, donc au-dessus du
  // seuil choisi ici.
  function looksLikePhone (): boolean {
    return window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 600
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
    // ?view=show (réglages/pilotage du poste) et l'index nu sans ?view= du tout
    // (page d'accueil par défaut, ex. lien partagé tel quel ou icône PWA mal
    // installée) ne sont jamais des liens destinés à un élève/professeur sur son
    // téléphone (le seul lien phone-compatible est ?view=scan, via le QR ou
    // l'appli installée, cf CLAUDE.md) — un téléphone qui y arrive quand même n'a
    // rien à y faire : redirigé vers l'écran de scan plutôt que de lui montrer une
    // interface pensée grand écran. selectedView === null (pas juste "résolu en
    // 'home' faute de mieux") pour ne jamais intercepter un ?view=home explicite
    // (ex. bouton "Accueil" de la nav, cliqué volontairement depuis un téléphone).
    if (looksLikePhone() && (newView === 'show' || selectedView === null)) {
      newView = 'scan'
      newAction = ''
      window.history.replaceState({}, '', '?view=scan')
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
  {:else if $currentView === 'legal'}
    <Legal />
  {:else}
    <Home />
  {/if}
{/if}
