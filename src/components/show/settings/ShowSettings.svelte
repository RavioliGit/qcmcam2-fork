<script lang="ts">
  import { forkPicker } from '../../../lib/ts/services/forkPicker'
  import ModalCallRoll from './ModalCallRoll.svelte'
  import ModalGroupMaker from './ModalGroupMaker.svelte'
  import { onMount, onDestroy, tick } from 'svelte'
  import { currentGroup, groups, qcms, config, sections, settingsLoaded } from '../../../lib/ts/services/store'
  import Group from '../../../lib/ts/models/group'
  import type QcmList from '../../../lib/ts/models/qcmsList'
  import storage from '../../../lib/ts/services/storage'
  import utils from '../../../lib/ts/services/utils'
  import camera, { RESOLUTION_PRESETS } from '../../../lib/ts/services/camera'
  import { showModal } from '../../../lib/ts/services/modal'
  import { saveSettings } from '../../../lib/ts/services/settings'
  import type Student from '../../../lib/ts/models/student'
  import { t, currentLocale } from '../../../lib/ts/services/i18n'
  // Grille de l'écran de projection, partagée par les composants show/
  // (les sélecteurs traversent leurs frontières, cf. l'en-tête du fichier).
  import '../../../styles/show.css'

  export let startQCM: (groups: Group[], rollCallIsOver?: boolean) => Promise<void>
  export let cancelShow: () => Promise<void>
  // Appairage anticipé du scan par smartphone (Show.svelte, syncPreShowScanSessions) :
  // prévenu à chaque changement de cameraMode/mode pour que le QR code soit déjà
  // affiché avant que "Démarrer" ne soit cliqué, pas seulement une fois le diaporama
  // lancé. Valeur par défaut no-op pour les tests/usages qui ne branchent pas ce prop.
  export let onCameraModeChange: (cameraMode: 'webcam' | 'smartphone' | 'both', mode: 'normal' | 'double' | 'duel') => void = () => {}

  let mode: 'normal' | 'double' | 'duel' = 'normal'
  let duelRelay = false
  let filter1 = 'hidden', filter2 = 'hidden'
  let initialSelect: string[] = ['', '']
  // Choix du mode caméra (radio qcm-mode-choice, lu par Show.svelte/startQCM via
  // utils.forms.getRadioValue('camera-mode-choice')). Le mode "duel" exige la
  // même réactivité des deux côtés (webcam uniquement, cf CLAUDE.md) : on force
  // "webcam" et on désactive les deux autres choix tant que duel est sélectionné.
  let cameraMode: 'webcam' | 'smartphone' | 'both' = 'webcam'
  $: if (mode === 'duel' && cameraMode !== 'webcam') cameraMode = 'webcam'
  $: onCameraModeChange(cameraMode, mode)
  // Caméras détectées à la dernière construction du <select id="selectCameraChoice">
  // (deviceId, libellé, index) : conservé pour retrouver le deviceId d'une caméra
  // choisie par index (cf. anonymeCamera.ts, même besoin côté sondage anonyme).
  let cameraDevices: Array<[string, string, number]> = []
  // Aperçu caméra agrandi (plein écran) pour repérer un défaut de vision
  let cameraZoomed = false

  let mounted = false
  onMount(() => {
    QCMCamOptions($groups, $qcms)
    mounted = true
  })

  // La restauration ne peut pas se faire une seule fois au montage :
  //  - App.svelte lit la config en base (Dexie) de façon asynchrone, donc $config
  //    ne vaut encore que emptyConfig quand onMount s'exécute ($settingsLoaded) ;
  //  - {#key $currentLocale} reconstruit tout le DOM de ce composant à chaque
  //    changement de langue, ce qui remet les champs à leurs valeurs du markup.
  // On (ré)applique donc après chaque flush concerné. restoreShowSettings() est
  // idempotent, la relancer ne coûte rien. $config n'est volontairement pas
  // référencé ici (uniquement dans la fonction appelée) pour ne pas re-déclencher
  // la restauration à chaque clic de l'utilisateur, qui écrit dans $config.
  $: if (mounted && $settingsLoaded && $currentLocale !== undefined) {
    tick().then(restoreShowSettings).catch((err: unknown) => { console.error(err) })
  }

  // Réglages non pilotés par une variable Svelte réactive (pas besoin d'affichage
  // conditionnel) : réappliqués directement sur le DOM, comme le reste
  // de ce composant (cf. QCMCamOptions/setQcmGroupSelect, déjà très impératif).
  function restoreShowSettings (): void {
    mode = $config.showMode
    cameraMode = $config.showCameraMode
    duelRelay = $config.showDuelMode === 'relay'
    // le mode est lu dans le DOM au démarrage du diaporama
    // (Show.svelte, getRadioValue('qcm-mode-choice')) : la variable `mode` ne
    // suffit pas, il faut cocher le radio correspondant.
    checkRadio('qcm-mode-choice0', $config.showMode === 'normal')
    checkRadio('qcm-mode-choice1', $config.showMode === 'double')
    checkRadio('qcm-mode-choice2', $config.showMode === 'duel')
    if (mode === 'double') setQcmGroupSelect()
    checkRadio('qcm-start-choice0', $config.showStartMode === 'slider')
    checkRadio('qcm-start-choice1', $config.showStartMode === 'hidden')
    checkRadio('qcm-start-choice2', $config.showStartMode === 'appel')
    checkRadio('qcm-slides-choice0', $config.showSlidesMode === 'all')
    checkRadio('qcm-slides-choice1', $config.showSlidesMode === 'extract')
    utils.forms.setValue('qcm-slides-number', String($config.showSlidesNumber))
    checkRadio('qcm-order-questions-choice0', $config.showOrderQuestions === 'ordered')
    checkRadio('qcm-order-questions-choice1', $config.showOrderQuestions === 'random')
    checkRadio('qcm-order-answers-choice0', $config.showOrderAnswers === 'ordered')
    checkRadio('qcm-order-answers-choice1', $config.showOrderAnswers === 'random')
    checkRadio('qcm-slides-choice00', $config.showSlidesMode2 === 'all')
    checkRadio('qcm-slides-choice10', $config.showSlidesMode2 === 'extract')
    utils.forms.setValue('qcm-slides-number0', String($config.showSlidesNumber2))
    checkRadio('qcm-order-questions-choice00', $config.showOrderQuestions2 === 'ordered')
    checkRadio('qcm-order-questions-choice01', $config.showOrderQuestions2 === 'random')
    checkRadio('qcm-order-answers-choice00', $config.showOrderAnswers2 === 'ordered')
    checkRadio('qcm-order-answers-choice01', $config.showOrderAnswers2 === 'random')
    checkRadio('qcm-duel-mode-choice0', $config.showDuelMode === 'team')
    checkRadio('qcm-duel-mode-choice1', $config.showDuelMode === 'relay')
    utils.forms.setValue('qcm-duel-relay-delay', String($config.showDuelRelayDelay))
    // Caméra : le <select> est peuplé de façon asynchrone (enumerateDevices) et
    // vidé par la reconstruction du DOM au changement de langue. On le rebâtit
    // s'il est vide (refreshCamerasList réapplique la caméra mémorisée en fin de
    // construction), sinon on se contente de resélectionner celle qui est mémorisée.
    const $selectCameraChoice = document.getElementById('selectCameraChoice') as HTMLSelectElement | null
    if ($selectCameraChoice !== null) {
      if ($selectCameraChoice.childNodes.length < 1) {
        refreshCamerasList($selectCameraChoice).catch((err: unknown) => { console.error(err) })
      } else {
        applySavedCamera($selectCameraChoice)
      }
    }
  }
  function checkRadio (id: string, checkIt: boolean): void {
    if (!checkIt) return
    const el = utils.DOM.getById(id) as HTMLInputElement | null
    if (el !== null) el.checked = true
  }

  // quitte la vue show (navigation vers un autre onglet) sans repasser par
  // cancelShow : sans ça la webcam (aperçu ou détection) continuait de
  // tourner en arrière-plan, invisible, tant que l'appli restait ouverte
  onDestroy(() => {
    const videoElement = document.getElementById('videotest')
    if (videoElement !== null) camera.stop(videoElement as HTMLVideoElement)
  })

  // $groups/$qcms sont chargés de façon asynchrone par App.svelte au démarrage :
  // sur un chargement direct de ?view=show, onMount peut s'exécuter avant que ces
  // stores soient peuplés. On reconstruit la liste dès qu'ils le sont réellement.
  $: if ($groups.length > 0 || $qcms.list.length > 0) {
    QCMCamOptions($groups, $qcms)
  }

  async function QCMCamOptions (groups: Group[], qcms: QcmList): Promise<void> {
    const $selectCameraChoice = document.getElementById('selectCameraChoice') as HTMLSelectElement | null
    const selectQCM = utils.DOM.getById('select-qcm-choice') as HTMLSelectElement | null
    const selectQCM0 = utils.DOM.getById('select-qcm-choice0') as HTMLSelectElement | null
    // $groups/$qcms peuvent déjà être peuplés au moment où CE composant est
    // (ré)instancié (ex. revenir sur l'onglet Démarrer après l'avoir déjà quitté une
    // fois dans la même session) : la clause réactive ci-dessus s'évalue alors dès la
    // construction du composant, avant que son fragment DOM soit monté — contrairement
    // au cas du tout premier chargement de l'appli (seul cas déjà couvert par le
    // commentaire ci-dessus), où $groups/$qcms sont encore vides à cet instant et cette
    // même clause ne fait donc rien. onMount() rappelle de toute façon cette fonction
    // une fois le DOM réellement monté, donc un appel prématuré ici est un no-op sûr.
    if ($selectCameraChoice === null || selectQCM === null || selectQCM0 === null) return
    if ($selectCameraChoice.childNodes.length < 1) {
      await refreshCamerasList($selectCameraChoice)
    }
    const promises = [
      storage.db.store_data.get('QCMCamlatestSelectedGroup'),
      storage.db.store_data.get('QCMCamlatestSelectedQCM')
    ]
    Promise.all(promises).then((values) => {
      const latestSelectedGroup = values[0]?.data
      const latestSelectedQCM = values[1]?.data
      const $selectGroup = utils.DOM.getById('select-group-choice')
      if ($selectGroup !== null && selectQCM !== null) {
        $selectGroup.innerHTML = ''
        selectQCM.innerHTML = ''
        selectQCM0.innerHTML = ''
        for (const group of groups) {
          const hasSubgroups = group.subgroups[0].length > 0 && group.subgroups[1].length > 0
          const label = hasSubgroups ? t('show.settings.groupWithSubgroups', { name: group.name }) : group.name
          const option = utils.DOM.createOption({ value: String(group.id), text: label })
          if (latestSelectedGroup === String(group.id)) option.selected = true
          option.onclick = () => {
            currentGroup.set(group)
            setQcmGroupSelect()
            storage.db.store_data.put({ uid: 'QCMCamlatestSelectedGroup', data: String(group.id) })
          }
          $selectGroup.appendChild(option)
        }
        const $nbQuestions = utils.DOM.getById('qcm-nb-slides') as HTMLSpanElement
        const $nbQuestions0 = utils.DOM.getById('qcm-nb-slides0') as HTMLSpanElement
        let nbOfQuestions = 0
        let nbOfQuestions0 = 0
        if ($config.isAlphabeticallySorted) {
          qcms.list.sort((a, b) => a[1].localeCompare(b[1]))
        }
        for (const qcm of qcms.list) {
          const option = utils.DOM.createOption({ value: String(qcm[0]), text: qcm[1] })
          const option0 = utils.DOM.createOption({ value: String(qcm[0]), text: qcm[1] })
          option.dataset.nbOfQuestions = String(qcm[3])
          option0.dataset.nbOfQuestions = String(qcm[3])
          if (latestSelectedQCM === String(qcm[0])) {
            option.selected = true
            nbOfQuestions = qcm[3]
          }
          if ($nbQuestions !== null) $nbQuestions.innerText = '(' + String(nbOfQuestions) + ')'

          option.onclick = () => {
            nbOfQuestions = 0
            storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: String(qcm[0]) })
            // mise à jour du nombre de questions
            if (selectQCM !== null) {
              selectQCM.querySelectorAll('option').forEach((oneOption) => {
                if (oneOption.selected) {
                  nbOfQuestions += Number(oneOption.dataset.nbOfQuestions)
                }
              })
              $nbQuestions.innerText = '(' + String(nbOfQuestions) + ')'
              // mise à jour du nombre max du champ extrait
              const inputSlideNumber = utils.DOM.getById('qcm-slides-number') as HTMLInputElement
              inputSlideNumber.max = String(nbOfQuestions - 1)
              if (Number(inputSlideNumber.value) > nbOfQuestions - 1) inputSlideNumber.value = String(nbOfQuestions - 1)
            }
          }
          option0.onclick = () => {
            nbOfQuestions0 = 0
            if (selectQCM0 !== null) {
              selectQCM0.querySelectorAll('option').forEach((oneOption) => {
                if (oneOption.selected) {
                  nbOfQuestions0 += Number(oneOption.dataset.nbOfQuestions)
                }
              })
              $nbQuestions0.innerText = '(' + String(nbOfQuestions0) + ')'
              // mise à jour du nombre max du champ extrait
              const inputSlideNumber = utils.DOM.getById('qcm-slides-number0') as HTMLInputElement
              inputSlideNumber.max = String(nbOfQuestions0 - 1)
              if (Number(inputSlideNumber.value) > nbOfQuestions0 - 1) inputSlideNumber.value = String(nbOfQuestions0 - 1)
            }
          }
          selectQCM.appendChild(option)
          selectQCM0.appendChild(option0)
        }
        initialSelect = [selectQCM.innerHTML, selectQCM0.innerHTML]
      }
    }).catch(error => {
      console.log(error)
      const $selectGroup = utils.DOM.getById('select-group-choice')
      if ($selectGroup !== null && selectQCM !== null) {
        $selectGroup.innerHTML = ''
        selectQCM.innerHTML = ''
        for (const group of groups) {
          const option = utils.DOM.createOption({ value: group.name, text: group.name })
          option.onclick = () => { storage.db.store_data.put({ uid: 'QCMCamlatestSelectedGroup', data: group.name }) }
          $selectGroup.appendChild(option)
        }
        for (const qcm of qcms.list) {
          const option = utils.DOM.createOption({ value: String(qcm[0]), text: qcm[1] })
          option.onclick = () => { storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: String(qcm[0]) }) }
          selectQCM.appendChild(option)
        }
      }
    })
  }

  // Construction de la liste des caméras en cours : QCMCamOptions (montage) et
  // restoreShowSettings (arrivée de la config, changement de langue) peuvent tous
  // deux la demander, sans quoi enumerateDevices/camera.start tourneraient en double.
  let camerasListPending = false
  async function refreshCamerasList (container?: HTMLSelectElement): Promise<void> {
    if (container === undefined) {
      container = utils.DOM.getById('selectCameraChoice') as HTMLSelectElement
    }
    if (camerasListPending) return
    camerasListPending = true
    await camera.detect().then((data) => {
      if (container !== null) {
        container.innerHTML = '<option value="-1">' + t('show.settings.camera.noCamera') + '</option>'
        cameraDevices = typeof data !== 'string' ? data : []
        if (typeof data !== 'string') {
          data.forEach(element => {
            const option = utils.DOM.createOption({ text: element[1], value: String(element[2]) })
            container.appendChild(option)
          })
        } else {
          alert(data)
        }
        container.onchange = () => { selectCameraByIndex(Number(container.value)) }
        applySavedCamera(container)
      }
    }).finally(() => { camerasListPending = false })
  }

  // Rétablit la caméra mémorisée (par deviceId, robuste au réordonnancement de
  // enumerateDevices() contrairement à l'index, cf. anonymeCamera.ts) si elle est
  // toujours branchée. Ne fait rien si elle est déjà sélectionnée : sans ce garde,
  // chaque restauration relancerait inutilement le flux vidéo.
  function applySavedCamera (container: HTMLSelectElement): void {
    if ($config.showCameraDeviceId === '') return
    const saved = cameraDevices.find(([id]) => id === $config.showCameraDeviceId)
    if (saved === undefined || container.value === String(saved[2])) return
    container.value = String(saved[2])
    selectCameraByIndex(saved[2])
  }

  function selectCameraByIndex (index: number): void {
    camera.useMaxResolution()
    camera.setSource(index)
    $config.showCameraDeviceId = cameraDevices.find(([, , i]) => i === index)?.[0] ?? ''
    saveSettings()
    if ($config.showCameraResolution !== 'max') {
      const [width, height] = $config.showCameraResolution.split('x').map(Number)
      if (Number.isFinite(width) && Number.isFinite(height)) camera.setPreferredResolution(width, height)
    }
    const $cameraVideo = document.getElementById('videotest') as HTMLVideoElement
    utils.DOM.text('camera-stream-info', '')
    if ($cameraVideo !== null) {
      camera.start($cameraVideo)
        .then(async () => {
          updateCameraStreamInfo()
          await camera.testResolutions($cameraVideo)
          updateCameraStreamInfo()
          populateResolutionChoices()
        })
        .catch((err: unknown) => { console.error(err) })
    }
  }
  // résolution/fps réellement obtenus, affichés à côté de l'aperçu caméra une
  // fois le flux ouvert (camera.streamInfo n'est renseigné qu'une fois
  // camera.start() résolu, cf recordStreamInfo dans camera.ts)
  function updateCameraStreamInfo (): void {
    if (!camera.isReady) {
      utils.DOM.text('camera-stream-info', '')
      return
    }
    const { width, height, frameRate } = camera.streamInfo
    utils.DOM.text('camera-stream-info', width > 0 ? String(width) + '×' + String(height) + ' @ ' + String(frameRate) + ' fps' : '')
  }

  // Libellé de l'option "maximale" : dérive le nom court (4K, 2K, Full HD, HD...)
  // du preset RESOLUTION_PRESETS qui correspond exactement à camera.maxResolution
  // plutôt que de l'écrire en dur, puisque la résolution native maximale dépend
  // de la caméra (pas toujours 4K).
  function maxResolutionLabel (): string {
    const max = camera.maxResolution
    if (max === null) return t('show.settings.camera.resolutionMax')
    const preset = RESOLUTION_PRESETS.find(p => p.width === max.width && p.height === max.height)
    if (preset !== undefined) {
      const shortName = /\(([^)]+)\)/.exec(preset.label)?.[1] ?? preset.label
      return t('show.settings.camera.resolutionMaxNamed', { name: shortName })
    }
    return t('show.settings.camera.resolutionMaxSized', { width: String(max.width), height: String(max.height) })
  }

  // reconstruit le sélecteur de résolution à partir de camera.resolutionTestResults
  // (rempli par camera.testResolutions, appelé après chaque changement de caméra) :
  // une option par résolution compatible, plus "maximale (…)" en tête - sans
  // dupliquer une résolution testée qui correspond déjà à la résolution
  // maximale (camera.maxResolution). Les résolutions ≤720p sont affichées en
  // rouge avec une infobulle : la détection ArUco fonctionne moins bien à
  // basse résolution (marqueurs trop petits/peu de pixels), sans empêcher pour
  // autant de choisir cette option.
  function populateResolutionChoices (): void {
    const select = document.getElementById('cameraResolutionChoice') as HTMLSelectElement | null
    if (select === null) return
    select.innerHTML = ''
    const maxOption = utils.DOM.createOption({ value: 'max', text: maxResolutionLabel() })
    maxOption.selected = camera.getPreferredResolution() === null
    select.appendChild(maxOption)
    for (const result of camera.resolutionTestResults) {
      if (!result.supported) continue
      const max = camera.maxResolution
      if (max !== null && result.width === max.width && result.height === max.height) continue
      const option = utils.DOM.createOption({ value: String(result.width) + 'x' + String(result.height), text: result.label })
      const preferred = camera.getPreferredResolution()
      if (preferred !== null && preferred.width === result.width && preferred.height === result.height) {
        option.selected = true
      }
      if (result.height <= 720) {
        option.style.color = 'red'
        option.title = t('show.settings.camera.resolutionLowWarning')
      }
      select.appendChild(option)
    }
  }

  function onResolutionChoiceChange (): void {
    const select = document.getElementById('cameraResolutionChoice') as HTMLSelectElement | null
    const $cameraVideo = document.getElementById('videotest') as HTMLVideoElement | null
    if (select === null || $cameraVideo === null) return
    if (select.value === 'max') {
      camera.useMaxResolution()
    } else {
      const [width, height] = select.value.split('x').map(Number)
      camera.setPreferredResolution(width, height)
    }
    $config.showCameraResolution = select.value
    saveSettings()
    camera.start($cameraVideo)
      .then(() => { updateCameraStreamInfo() })
      .catch((err: unknown) => { console.error(err) })
  }

  function setQcmGroupSelect() {
    if (mode !== 'double') return
    // récupération de la liste des groupes sélectionnés
    const $selectGroup = utils.DOM.getById('select-group-choice') as HTMLSelectElement
    const selectedGroups = []
    if ($selectGroup !== null) {
      for (const option of Array.from($selectGroup.options)) {
        if (option.selected) {
          selectedGroups.push(Number(option.index))
        }
      }
      if (selectedGroups.length > 2) {
        alert(t('show.tooManyGroupsSelected'))
      }
      if (selectedGroups.length === 2) {
        // alimenter les radios avec les noms des groupes
        utils.DOM.text('groupqcmselect0label', $groups[selectedGroups[0]].name)
        utils.forms.setValue('groupqcmselect0', String($groups[selectedGroups[0]].id))
        utils.DOM.text('groupqcmselect20label', $groups[selectedGroups[0]].name)
        utils.forms.setValue('groupqcmselect20', String($groups[selectedGroups[0]].id))
        utils.DOM.text('groupqcmselect1label', $groups[selectedGroups[1]].name)
        utils.forms.setValue('groupqcmselect1', String($groups[selectedGroups[1]].id))
        utils.DOM.text('groupqcmselect21label', $groups[selectedGroups[1]].name)
        utils.forms.setValue('groupqcmselect21', String($groups[selectedGroups[1]].id))
      } else if (selectedGroups.length === 1 && $groups[selectedGroups[0]].subgroups[0].length > 0 && $groups[selectedGroups[0]].subgroups[1].length > 0) {
        // alimenter les radios avec les sous-groupes, si les deux sont définis
        utils.DOM.text('groupqcmselect0label', t('show.groupA'))
        utils.forms.setValue('groupqcmselect0', String($groups[selectedGroups[0]].id) + ',0')
        utils.DOM.text('groupqcmselect20label', t('show.groupA'))
        utils.forms.setValue('groupqcmselect20', String($groups[selectedGroups[0]].id) + ',0')
        utils.DOM.text('groupqcmselect1label', t('show.groupB'))
        utils.forms.setValue('groupqcmselect1', String($groups[selectedGroups[0]].id) + ',1')
        utils.DOM.text('groupqcmselect21label', t('show.groupB'))
        utils.forms.setValue('groupqcmselect21', String($groups[selectedGroups[0]].id) + ',1')
      } else {
        // rien de valide (0 groupe, plus de 2 groupes, ou 1 groupe sans ses
        // deux sous-groupes) : on efface plutôt que de garder affichée une
        // sélection précédente qui ne correspond plus au choix actuel -
        // startQCM revalide de toute façon tout à partir de zéro au démarrage,
        // mais l'affichage ne doit pas mentir en attendant
        utils.DOM.text('groupqcmselect0label', t('show.groupA'))
        utils.forms.setValue('groupqcmselect0', '')
        utils.DOM.text('groupqcmselect20label', t('show.groupA'))
        utils.forms.setValue('groupqcmselect20', '')
        utils.DOM.text('groupqcmselect1label', t('show.groupB'))
        utils.forms.setValue('groupqcmselect1', '')
        utils.DOM.text('groupqcmselect21label', t('show.groupB'))
        utils.forms.setValue('groupqcmselect21', '')
      }
    }
  }

  function checkGroups(a:number, b:number) {
    let groupOfRadio = ''
    if (a === 0) groupOfRadio = '2'
    b = 1 - b
    const otherRadio = document.getElementById('groupqcmselect' + groupOfRadio + String(b)) as HTMLInputElement
    otherRadio.checked = true
  }

  function createSubgroups (groups: Group[]) {
    // vérifier qu'il n'y a qu'un groupe sélectionné
    const groupChoice = utils.DOM.getById('select-group-choice') as HTMLSelectElement
    const groupIds = []
    // nombre d'éléments sélectionnés
    for (const option of Array.from(groupChoice.options)) {
      if (option.selected && option.value !== '') {
        groupIds.push(option.value)
      }
    }
    if (groupIds.length === 0) {
      alert(t('show.settings.selectOneGroup'))
    } else if (groupIds.length > 1) {
      alert(t('show.settings.selectOnlyOneGroup'))
    } else {
      // récupération des élèves du groupe
      currentGroup.set(Group.getGroupById(Number(groupIds[0]), groups))
      // afficher les élèves
      if ($currentGroup !== undefined) {
        // check si des sous groupes existent déjà dans le groupe
        if ($currentGroup.subgroups[0].length === 0) {
          for (const key in $currentGroup.students) {
            $currentGroup.moveToSubgroup(0, Number(key))
          }
        }
        displaySubgroups($currentGroup)
      }
    }
  }

  // Filtre texte (nom du qcm) et filtre section combinés en ET logique : les
  // deux se rebâtissent depuis $qcms.list à chaque appel plutôt que de
  // filtrer le DOM déjà affiché, donc l'ordre dans lequel le texte/la section
  // ont été renseignés n'a pas d'importance - le résultat est toujours
  // recalculé à partir des deux critères actuels.
  function qcmsFilter(number: string): void {
    const selectQCM = utils.DOM.getById('select-qcm-choice') as HTMLSelectElement
    const selectQCM0 = utils.DOM.getById('select-qcm-choice0') as HTMLSelectElement
    const qcmChoiceNumber = number
    const textValue = (utils.DOM.getById('qcm-filter' + qcmChoiceNumber) as HTMLInputElement).value
    const sectionValue = (utils.DOM.getById('qcm-section-filter' + qcmChoiceNumber) as HTMLSelectElement).value
    const hasTextFilter = textValue.length >= 2
    const hasSectionFilter = sectionValue !== ''
    if (!hasTextFilter && !hasSectionFilter) {
      restoreQcmList(number)
      return
    }
    const selectQCMFiltered = qcmChoiceNumber === '' ? selectQCM : selectQCM0
    selectQCMFiltered.innerHTML = ''
    const $nbQuestions = utils.DOM.getById('qcm-nb-slides' + qcmChoiceNumber)
    let nbOfQuestions = 0
    const extractChoice = [...$qcms.list]
    if ($config.isAlphabeticallySorted) {
      extractChoice.sort((a, b) => a[1].localeCompare(b[1]))
    }
    for (const qcm of extractChoice) {
      if (hasTextFilter && !qcm[1].toLowerCase().includes(textValue.toLowerCase())) {
        continue
      }
      if (hasSectionFilter && String(qcm[4] ?? 0) !== sectionValue) {
        continue
      }
      const option = utils.DOM.createOption({ value: String(qcm[0]), text: qcm[1] })
      option.dataset.nbOfQuestions = String(qcm[3])
      if ($nbQuestions !== null) $nbQuestions.innerText = '(' + String(nbOfQuestions) + ')'
      option.onclick = () => {
        nbOfQuestions = 0
        storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: String(qcm[0]) })
        // mise à jour du nombre de questions
        if ($nbQuestions !== null) {
          selectQCMFiltered.querySelectorAll('option').forEach((oneOption) => {
            if (oneOption.selected) {
              nbOfQuestions += Number(oneOption.dataset.nbOfQuestions)
            }
          })
          $nbQuestions.innerText = '(' + String(nbOfQuestions) + ')'
          // mise à jour du nombre max du champ extrait
          const inputSlideNumber = utils.DOM.getById('qcm-slides-number'+qcmChoiceNumber) as HTMLInputElement
          inputSlideNumber.max = String(nbOfQuestions - 1)
          if (Number(inputSlideNumber.value) > nbOfQuestions - 1) inputSlideNumber.value = String(nbOfQuestions - 1)
        }
      }
      selectQCMFiltered.appendChild(option)
    }
  }

  function restoreQcmList (number: string): void {
    const selectQCM = utils.DOM.getById('select-qcm-choice') as HTMLSelectElement
    const selectQCM0 = utils.DOM.getById('select-qcm-choice0') as HTMLSelectElement
    const selectQCMFiltered = number === '' ? selectQCM : selectQCM0
    selectQCMFiltered.innerHTML = initialSelect[number === '' ? 0 : 1]
    const sectionFilter = utils.DOM.getById('qcm-section-filter' + number) as HTMLSelectElement | null
    if (sectionFilter !== null) sectionFilter.value = ''
  }

  function displaySubgroups (group: Group): void {
    // zones pour la répartition
    const $containerA = utils.DOM.getById('gpA-container') as HTMLElement
    const $containerB = utils.DOM.getById('gpB-container') as HTMLElement
    $containerA.innerHTML = ''
    $containerB.innerHTML = ''
    const containers = [$containerA, $containerB]
    for (const [key, subgroup] of group.subgroups.entries()) {
      containers[key].innerHTML = '';
      ((containers[key].parentNode as HTMLElement).querySelector('.label') as HTMLLabelElement).innerText = t(key === 0 ? 'show.settings.groupACount' : 'show.settings.groupBCount', { count: subgroup.length })
      for (const studentId of subgroup) {
        const student = group.students[studentId]
        if (student === undefined) {
          // suppression du sous groupe
          group.subgroups[key].splice(group.subgroups[key].indexOf(Number(studentId)), 1)
          group.save()
          displaySubgroups(group)
          return // le student n'existe pas/plus
        }
        const studentCard = createStudentCard(student)
        studentCard.onclick = () => {
          group.moveToSubgroup(1 - key, student.id)
          displaySubgroups(group)
        }
        containers[key].appendChild(studentCard)
      }
    }
    refreshGroupOptionLabel(group)
  }
  function refreshGroupOptionLabel (group: Group): void {
    // rafraîchit l'étiquette "(sous-groupes)" du groupe sélectionné dans la liste
    // déroulante à chaque création ou modification des sous-groupes
    const $selectGroup = utils.DOM.getById('select-group-choice') as HTMLSelectElement | null
    if ($selectGroup === null) return
    const option = Array.from($selectGroup.options).find((o) => o.value === String(group.id))
    if (option === undefined) return
    const hasSubgroups = group.subgroups[0].length > 0 && group.subgroups[1].length > 0
    option.text = hasSubgroups ? t('show.settings.groupWithSubgroups', { name: group.name }) : group.name
  }
  function createStudentCard (student: Student): HTMLElement {
    const card = utils.DOM.create('article', { class: 'student pointer', id: 'gp-student' + String(student.markerId) })
    card.dataset.markerId = String(student.markerId)
    const cardMarker = utils.DOM.create('div', { class: 'markerid', text: String(student.markerId) })
    const cardName = utils.DOM.create('div', { class: 'studentname', text: (student.name ?? '') + ' ' + (student.firstname ?? '') })
    card.appendChild(cardMarker)
    card.appendChild(cardName)
    return card
  }
</script>

{#key $currentLocale}
<div id="show-settings" class="tab mx-6 fork-ss">
  <div class="fork-ss-head">
    <h1 class="title is-3">{t('show.settings.title')}</h1>
    <button class="button is-light is-large fork-ss-play" on:click={() => { startQCM($groups).catch(err => { console.log(err) }) }}>
      <img src="images/play-circle-line.svg" alt={t('show.settings.playButtonAlt')}>
      <span>{t('fork.ss.start')}</span>
    </button>
  </div>
  <!-- [fork Primaria] página en cuatro tarjetas numeradas (mismos controles que antes) -->
  <div class="block fork-ss-card fork-ss-modes">
    <h2 class="fork-ss-title"><span>1</span>{t('show.settings.mode.label')}</h2>
    <div class="columns">
      <div class="column">
        <input type="radio" class="is-checkradio is-success" value="normal" name="qcm-mode-choice"
          id="qcm-mode-choice0"
          checked={true}
          on:click={() => { mode = 'normal'; $config.showMode = mode; saveSettings() }}
        >
          <label for="qcm-mode-choice0">{t('show.settings.mode.normal')}</label>
          <p class="help">{t('show.settings.mode.normalHelp')}</p>
      </div>
      <div class="column">
        <input type="radio" class="is-checkradio is-success" value="double" name="qcm-mode-choice"
          id="qcm-mode-choice1"
          on:click={() => { mode = 'double';   setQcmGroupSelect(); $config.showMode = mode; saveSettings() }}
        >
          <label for="qcm-mode-choice1">{t('show.settings.mode.double')}</label>
          <p class="help">{t('show.settings.mode.doubleHelp')}</p>
      </div>
      <div class="column">
        <input type="radio" class="is-checkradio is-success" value="duel" name="qcm-mode-choice"
          id="qcm-mode-choice2"
          on:click={() => { mode = 'duel'; $config.showMode = mode; saveSettings() }}
        >
        <label for="qcm-mode-choice2">{t('show.settings.mode.duel')}</label>
        <p class="help">{t('show.settings.mode.duelHelp')}</p>
      </div>
    </div>
  </div>
  <div class="block fork-ss-card fork-ss-pick">
    <h2 class="fork-ss-title"><span>2</span>{t('fork.ss.what')}</h2>
    <div class="columns">
      <div class="column has-text-centered">
        <b>{t('show.settings.group.label')}</b><br>{t('show.settings.group.twoPossible')}<br>
        <select name="group-choice" class="select is-primary is-multiple border border-gray-400" id="select-group-choice" size="5"
          style="width: 50%; overflow: hidden;" multiple={true} use:forkPicker>
        </select><br>
        <button class="button" on:click={() => {
          showModal('qm-gp-maker')
          createSubgroups($groups)
        }}>{t('show.settings.group.subgroupsButton')}</button>
      </div>
      <div class="column has-text-centered has-background-light">
        <b>{t('show.settings.qcm.label')}</b><button title={t('show.settings.qcm.filterTitle')} id="icon-filter" on:click={() => {if(filter1 === 'hidden') filter1 = ''; else {filter1 = 'hidden'; restoreQcmList('')}}}><i class="ri-filter-line"></i></button>
        <div class="is-flex is-align-items-center {filter1 === 'hidden' ? 'is-hidden' : ''}" style="gap: 0.4em;">
          <input type="text" placeholder={t('show.settings.qcm.filterPlaceholder')} class="input" id="qcm-filter" on:input={() => qcmsFilter('')}>
          <select class="select" id="qcm-section-filter" on:change={() => qcmsFilter('')}>
            <option value="">{t('show.settings.qcm.allSections')}</option>
            {#each $sections as section}
              <option value={section.id}>{section.name}</option>
            {/each}
          </select>
        </div>
        {t('show.settings.qcm.multiSelect')}<br>
        <select name="qcm-choice" class="select is-info is-multiple border border-gray-400" id="select-qcm-choice" size="5"
          style="width: 95%;" multiple={true} use:forkPicker={{ countKey: 'fork.picker.questions' }}>
        </select><br>
        <div id="groupqcmselect" class="{mode === 'double' ? '' : 'is-hidden'}">
          <input type="radio" name="groupqcmselect" class="is-checkradio is-info" id="groupqcmselect0" on:click={() => checkGroups(0,0)} checked>
          <label for="groupqcmselect0" id="groupqcmselect0label">{t('show.groupA')}</label>
          <input type="radio" name="groupqcmselect" class="is-checkradio is-info" id="groupqcmselect1"  on:click={() => checkGroups(0,1)}>
          <label for="groupqcmselect1" id="groupqcmselect1label">{t('show.groupB')}</label>
        </div>
      </div>
      <div
        class="column has-text-centered has-background-light {mode === 'double' ? '' : 'is-hidden'}"
        id="qcm-choice2">
        <b>{t('show.settings.qcm2.label')}</b>
        <button id="icon-filter" title={t('show.settings.qcm.filterTitle')} on:click={() => {if(filter2 === 'hidden') filter2 = ''; else {filter2 = 'hidden'; restoreQcmList('0')}}}><i  class="ri-filter-line"></i></button>
        <div class="is-flex is-align-items-center {filter2 === 'hidden' ? 'is-hidden' : ''}" style="gap: 0.4em;">
          <input type="text" placeholder={t('show.settings.qcm.filterPlaceholder')} class="input" id="qcm-filter0" on:input={() => qcmsFilter('0')}>
          <select class="select" id="qcm-section-filter0" on:change={() => qcmsFilter('0')}>
            <option value="">{t('show.settings.qcm.allSections')}</option>
            {#each $sections as section}
              <option value={section.id}>{section.name}</option>
            {/each}
          </select>
        </div>
        {t('show.settings.qcm.multiSelect')}<br>
        <select name="qcm-choice0" class="select is-info is-multiple" id="select-qcm-choice0" size="5"
          style="width: 95%;" multiple={true} use:forkPicker={{ countKey: 'fork.picker.questions' }}>
        </select><br>
        <div id="groupqcmselect2">
          <input type="radio" name="groupqcmselect2" class="is-checkradio is-info" id="groupqcmselect20" on:click={() => checkGroups(1,0)}>
          <label for="groupqcmselect20" id="groupqcmselect20label">{t('show.groupA')}</label>
          <input type="radio" name="groupqcmselect2" class="is-checkradio is-info" id="groupqcmselect21" on:click={() => checkGroups(1,1)} checked>
          <label for="groupqcmselect21" id="groupqcmselect21label">{t('show.groupB')}</label>
        </div>
      </div>
    </div>
  </div>
  <div class="block fork-ss-card fork-ss-options">
    <h2 class="fork-ss-title"><span>3</span>{t('fork.ss.options')}</h2>
    <div class="columns">
      <div class="column">
        <b>{t('show.settings.start.label')}</b>
        <div class="field">
          &nbsp;<input type="radio" class="is-checkradio is-info" value="slider" name="qcm-start"
            id="qcm-start-choice0" checked={true}
            on:click={() => { $config.showStartMode = 'slider'; saveSettings() }}>
          <label for="qcm-start-choice0">{t('show.settings.start.atStart')}</label><br>
          <input type="radio" class="is-checkradio is-info" value="hidden" name="qcm-start" id="qcm-start-choice1"
            on:click={() => { $config.showStartMode = 'hidden'; saveSettings() }}>
          <label for="qcm-start-choice1">{t('show.settings.start.hidden')}</label><br>
          <input type="radio" class="is-checkradio is-info" name="qcm-start" id="qcm-start-choice2" value="appel"
            on:click={() => { $config.showStartMode = 'appel'; saveSettings() }}>
          <label for="qcm-start-choice2">{t('show.settings.start.rollCall')}</label>
        </div>
      </div>
      <div class="column has-background-light">
        <b>{t('show.settings.qcmParams.label')}</b>
        <div class="field">
          <p>{t('show.settings.questions.label')}</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" value="0" name="qcm-slides"
            id="qcm-slides-choice0" checked={true}
            on:click={() => { $config.showSlidesMode = 'all'; saveSettings() }}>
          <label for="qcm-slides-choice0">{t('show.settings.questions.all')} <span id="qcm-nb-slides">(0)</span></label><br>
          <input type="radio" class="is-checkradio is-info" value="extract" name="qcm-slides"
            id="qcm-slides-choice1"
            on:click={() => { $config.showSlidesMode = 'extract'; saveSettings() }}>
          <label for="qcm-slides-choice1">{t('show.settings.questions.extract')}</label>
          <input type="number" name="qcm-slides-number" id="qcm-slides-number" size="4" min="1" max="20" value="3"
            on:change={(e) => { $config.showSlidesNumber = Number(e.currentTarget.value); saveSettings() }}>
          {t('show.settings.questions.suffix')}
        </div>
        <div class="field">
          <p>{t('show.settings.questionsOrder.label')}</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-order-questions" id="qcm-order-questions-choice0" checked={true} value="ordered" on:click={() => { $config.showOrderQuestions = 'ordered'; saveSettings() }}><label for="qcm-order-questions-choice0">{t('show.settings.order.asIs')}</label>
          <input type="radio" class="is-checkradio is-info" name="qcm-order-questions" id="qcm-order-questions-choice1" value="random" on:click={() => { $config.showOrderQuestions = 'random'; saveSettings() }}><label for="qcm-order-questions-choice1" title={t('show.settings.order.titleIfAllowed')}>{t('show.settings.order.random')}</label>
        </div>
        <div class="field">
          <p>{t('show.settings.answersOrder.label')}</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-order-answers" id="qcm-order-answers-choice0" checked={true} value="ordered" on:click={() => { $config.showOrderAnswers = 'ordered'; saveSettings() }}><label for="qcm-order-answers-choice0">{t('show.settings.order.asIs')}</label>
          <input type="radio" class="is-checkradio is-info" name="qcm-order-answers" id="qcm-order-answers-choice1" value="random" on:click={() => { $config.showOrderAnswers = 'random'; saveSettings() }}><label for="qcm-order-answers-choice1" title={t('show.settings.order.titleIfAllowed')}>{t('show.settings.order.randomIfAllowed')}</label>
        </div>
      </div>
      <div class="column {mode === 'double' ? '' : 'is-hidden'}" id="qcm-questions-choice2">
        <b>{t('show.settings.qcmParams.label2')}</b>
        <div class="field">
          <p>{t('show.settings.questions.label')}</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" value="0" name="qcm-slides0"
            id="qcm-slides-choice00" checked={true}
            on:click={() => { $config.showSlidesMode2 = 'all'; saveSettings() }}>
          <label for="qcm-slides-choice00">{t('show.settings.questions.all')} <span id="qcm-nb-slides0">(0)</span></label><br>
          <input type="radio" class="is-checkradio is-info" value="extract" name="qcm-slides0"
            id="qcm-slides-choice10"
            on:click={() => { $config.showSlidesMode2 = 'extract'; saveSettings() }}>
          <label for="qcm-slides-choice10">{t('show.settings.questions.extract')}</label>
          <input type="number" name="qcm-slides-number0" id="qcm-slides-number0" size="4" min="1" max="20" value="3"
            on:change={(e) => { $config.showSlidesNumber2 = Number(e.currentTarget.value); saveSettings() }}>
          {t('show.settings.questions.suffix')}
        </div>
        <div class="field">
          <p>{t('show.settings.questionsOrder.label')}</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-order-questions0"
            id="qcm-order-questions-choice00" checked={true} value="ordered" on:click={() => { $config.showOrderQuestions2 = 'ordered'; saveSettings() }}><label for="qcm-order-questions-choice00">{t('show.settings.order.asIs')}</label>
          <input type="radio" class="is-checkradio is-info" name="qcm-order-questions0"
            id="qcm-order-questions-choice01" value="random" on:click={() => { $config.showOrderQuestions2 = 'random'; saveSettings() }}><label for="qcm-order-questions-choice01" title={t('show.settings.order.titleIfAllowed')}>{t('show.settings.order.random')}</label>
        </div>
        <div class="field">
          <p>{t('show.settings.answersOrder.label')}</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-order-answers0"
            id="qcm-order-answers-choice00" checked={true} value="ordered" on:click={() => { $config.showOrderAnswers2 = 'ordered'; saveSettings() }}><label for="qcm-order-answers-choice00">{t('show.settings.order.asIs')}</label>
          <input type="radio" class="is-checkradio is-info" name="qcm-order-answers0"
            id="qcm-order-answers-choice01" value="random" on:click={() => { $config.showOrderAnswers2 = 'random'; saveSettings() }}><label for="qcm-order-answers-choice01" title={t('show.settings.order.titleIfAllowed')}>{t('show.settings.order.random')}</label>
        </div>
      </div>
      <div class="column {mode === 'duel' ? '' : 'is-hidden'}" id="qcm-duel-choice">
        <b>{t('show.settings.duel.label')}</b>
        <div class="field">
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-duel-mode" id="qcm-duel-mode-choice0" value="team" checked={true} on:click={() => { duelRelay = false; $config.showDuelMode = 'team'; saveSettings() }}>
          <label for="qcm-duel-mode-choice0">{t('show.settings.duel.team')}</label>
          <p class="help">{t('show.settings.duel.teamHelp')}</p>
          <input type="radio" class="is-checkradio is-info" name="qcm-duel-mode" id="qcm-duel-mode-choice1" value="relay" on:click={() => { duelRelay = true; $config.showDuelMode = 'relay'; saveSettings() }}>
          <label for="qcm-duel-mode-choice1">{t('show.settings.duel.relay')}</label>
          <p class="help">{t('show.settings.duel.relayHelp')}</p>
        </div>
        <div class="field {duelRelay ? '' : 'is-hidden'}" id="qcm-duel-relay-options">
          <label for="qcm-duel-relay-delay">{t('show.settings.duel.relayDelay')}</label>
          <input type="number" name="qcm-duel-relay-delay" id="qcm-duel-relay-delay" size="4" min="0" max="30" value="3"
            on:change={(e) => { $config.showDuelRelayDelay = Number(e.currentTarget.value); saveSettings() }}>
        </div>
      </div>
    </div>
  </div>
  <div class="block fork-ss-card fork-ss-camera">
    <h2 class="fork-ss-title"><span>4</span>{t('fork.ss.cameraStart')}</h2>
    <div class="columns">
      <div class="column">
        <b>{t('show.settings.camera.label')}</b>
        <div class="field">
          &nbsp;<input type="radio" class="is-checkradio" value="webcam" name="camera-mode-choice"
            id="camera-mode-choice0" checked={cameraMode === 'webcam'} on:click={() => { cameraMode = 'webcam'; $config.showCameraMode = cameraMode; saveSettings() }}>
          <label for="camera-mode-choice0">{t('show.settings.camera.webcam')}</label>
          <p class="help">{t('show.settings.camera.webcamHelp')}</p>
          <input type="radio" class="is-checkradio" value="smartphone" name="camera-mode-choice"
            id="camera-mode-choice1" checked={cameraMode === 'smartphone'} disabled={mode === 'duel'} on:click={() => { cameraMode = 'smartphone'; $config.showCameraMode = cameraMode; saveSettings() }}>
          <label for="camera-mode-choice1">{t('show.settings.camera.smartphone')}</label>
          <p class="help">{t('show.settings.camera.smartphoneHelp')}</p>
          <input type="radio" class="is-checkradio" value="both" name="camera-mode-choice"
            id="camera-mode-choice2" checked={cameraMode === 'both'} disabled={mode === 'duel'} on:click={() => { cameraMode = 'both'; $config.showCameraMode = cameraMode; saveSettings() }}>
          <label for="camera-mode-choice2">{t('show.settings.camera.both')}</label>
          <p class="help">{t('show.settings.camera.bothHelp')}{mode === 'duel' ? t('show.settings.camera.bothHelpDuelSuffix') : ''}</p>
        </div>
      </div>
      <div class="column {cameraMode === 'smartphone' ? 'is-hidden' : ''}">
        <div>
          {t('show.settings.camera.inlineLabel')} <select id="selectCameraChoice"></select> <button on:click={() => refreshCamerasList()} title={t('show.settings.camera.refreshTitle')}><i class="ri-refresh-line"></i></button>
        </div>
        <div class="mt-2">
            {t('show.settings.camera.resolutionLabel')}
          <select id="cameraResolutionChoice" on:change={onResolutionChoiceChange}>
            <option value="max">{t('show.settings.camera.resolutionMax')}</option>
          </select>
        </div>
        <div class="is-flex is-align-items-center">
          <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-noninteractive-element-interactions -->
          <video autoplay muted playsinline id="videotest" class="is-hidden" class:zoomed={cameraZoomed}
            title={t('show.settings.camera.enlargeTitle')} on:click={() => { cameraZoomed = !cameraZoomed }}></video>
          <span id="camera-stream-info" class="ml-3 has-text-grey"></span>
        </div>
      </div>
    </div>
  </div>
</div>
<ModalCallRoll
  {startQCM}
  {cancelShow}
/>
<ModalGroupMaker
  {displaySubgroups}
/>
{/key}

<svelte:window on:keydown={(e) => { if (e.key === 'Escape') cameraZoomed = false }} />

<style>
  #videotest {
    width: 150px;
    margin: 1em 0 0 3em;
    cursor: zoom-in;
  }
  #videotest.zoomed {
    position: fixed;
    inset: 0;
    margin: auto;
    width: 96vw;
    height: 96vh;
    object-fit: contain;
    background: rgba(0, 0, 0, 0.9);
    box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.9);
    z-index: 1000;
    cursor: zoom-out;
  }
</style>
