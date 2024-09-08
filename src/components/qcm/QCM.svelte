<script lang="ts">
  import Qcm from '../../lib/ts/models/qcm'
  import type QcmList from '../../lib/ts/models/qcmsList'
  import { showModal } from '../../lib/ts/services/modal'
  import { QCMQuestionsList } from '../../lib/ts/services/qcm'
  import { currentQcm, qcms } from '../../lib/ts/services/store'
  import utils from '../../lib/ts/services/utils'
  import Button from '../shared/Button.svelte'
  import ModalQcmImport from './ModalQCMImport.svelte'

  function addQcm () {
    const qcm = new Qcm('Titre', 'qcmcam2')
    const question = qcm.createQuestion('<h3>Question 1</h3>')
    question.addAnwser('')
    question.addAnwser('')
    question.save()
    $qcms.list.push([qcm.id, qcm.name, qcm.questionsList[0], 1])
    QCMQuestionsList(qcm.name, qcm, $qcms, $qcms.list.length - 1)
  }

  function downloadQcms () {
    $qcms.export()
      .then(blob => {
        utils.file.download(blob, 'qcmcam-liste-des-qcm.txt')
      })
      .catch(err => {
        console.log(err)
      })
  }

  function QCMDelete (qcms: QcmList) {
    if (confirm('Vous êtes sur le point de supprimer le QCM.\nConfirmer ?')) {
      const editorQCMName = utils.DOM.getById('editor-qcm-name')
      if (editorQCMName !== null) {
        const qcmID = editorQCMName.dataset.id
        if ($currentQcm !== undefined && qcmID === $currentQcm.id) {
          qcms.deleteQcmById(qcmID).then(() => {
            qcms.save()
            emptyQCMQuestionsList()
            document.getElementById('btn-qcm')?.click()
          }).catch(err => { console.error('Erreur de suppression de QCM', err) })
        }
      }
    }
  }
  function emptyQCMQuestionsList (): void {
    const questionListName = utils.DOM.getById('question-list-name')
    if (questionListName !== null) {
      questionListName.innerHTML = ''
      questionListName.appendChild(document.createTextNode('Sélectionner un QCM...'))
    }
    const dom = utils.DOM.getById('questions-list')
    if (dom !== null) {
      dom.innerHTML = `<div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold is-flex">
      <div class="is-flex is-justify-content-center is-flex-direction-column mx-4"><i
          class="ri-arrow-left-s-line"></i></div>
      <div>Sélectionner/Créer/Charger un qcm<br> pour voir et éditer ses questions</div>
    </div>`
    }
  }
</script>

<div id="qm-qcm" class="is-hidden tab">
  <nav class="navbar">
    <div class="navbar-menu">
      <div class="navbar-brand">
        <div class="navbar-item"> Commandes :</div>
      </div>
      <div class="navbar-start">
        <Button on:click={addQcm}>
          <i class="ri-play-list-add-line"></i>
          Créer un qcm
        </Button>
        <Button on:click={() => showModal('qm-import-qcm')}>
          <i class="ri-file-upload-line"></i>
          Importer des qcm
        </Button>
        <Button on:click={downloadQcms}>
          <i class="ri-file-download-line"></i>
          Télécharger
        </Button>
        <!-- <a id="btn-save-qcms"><i class="ri-save-line"></i> Enregistrer</a>-->
      </div>
    </div>
  </nav>
  <div id="qcms-list">
    <div class="flex flex-row border-b">
      <ul class="flex flex-row items-center">
        <li class="h-12 px-2 border-b border-transparent hover:border-black transition-colors duration-300 flex items-center"><button class="h-12">Mes questionnaires</button></li>
        <li class="h-12 px-2 border-b border-transparent hover:border-black transition-colors duration-300 flex items-center"><button class="h-12" title="Ajouter une section"><i class="ri-add-line"></i></button></li>
      </ul>
    </div>
    <section id="section-qcms-0">
    </section>
  </div>
</div>
<div id="qm-qcm-editor" class="is-hidden tab is-flex">
  <div class="p-3 is-flex-grow-1">
    <div class="p-3" id="questions-list-container">
      <div id="qcm-name-commands">
        <button class="button is-danger" on:click={() => QCMDelete($qcms)}><i class="ri-delete-bin-line"></i></button>
      </div>
      <h4 id="question-list-name" class="title p-3">Sélectionner un QCM...</h4>
      <div id="questions-list-general-commands">
        <input id="switchShowCorrectAnswers" type="checkbox" name="switchShowCorrectAnswers"
          class="switch is-rounded">
        <label for="switchShowCorrectAnswers">Colorer les réponses correctes</label>
        <input id="switchIsQCMColored" type="checkbox" name="switchIsQCMColored" class="switch is-rounded is-info">
        <label for="switchIsQCMColored">Colorer les réponses</label>
        <div class="is-hidden" id="ColorEditorQCM">
          <div class="field is-horizontal" id="defaultColorsEditor">
            <button class="button" id="defaultColorEditor0">Défaut
              <span id="editorConfigColor1">A</span>
              <span id="editorConfigColor2">B</span>
              <span id="editorConfigColor3">C</span>
              <span id="editorConfigColor4">D</span>
            </button>
            <label for="defaultColorEditor1" class="field-label">A</label>
            <input type="color" id="defaultColorEditor1" class="input is-link" value="#a8f9f9">
            <label for="defaultColorEditor2" class="field-label">B</label>
            <input type="color" id="defaultColorEditor2" class="input is-link" value="#f9b7d8">
            <label for="defaultColorEditor3" class="field-label">C</label>
            <input type="color" id="defaultColorEditor3" class="input is-link" value="#c5bcf8">
            <label for="defaultColorEditor4" class="field-label">D</label>
            <input type="color" id="defaultColorEditor4" class="input is-link" value="#f8f596">
          </div>
        </div>
      </div>
      <div id="questions-list">
        <div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold is-flex">
          <div class="is-flex is-justify-content-center is-flex-direction-column mx-4"><i
              class="ri-arrow-left-s-line"></i></div>
          <div>Sélectionner/Créer/Charger un qcm<br> pour voir et éditer ses questions</div>
        </div>
      </div>
    </div>
  </div>
</div>
<ModalQcmImport />
