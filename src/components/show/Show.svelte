<script lang="ts">
  import { onMount } from 'svelte'
  import { currentAction, currentGroup, groups, qcms } from '../../lib/ts/services/store'
  import ShowPlay from './ShowPlay.svelte'
  import ShowSettings from './settings/ShowSettings.svelte'
  import type Group from '../../lib/ts/models/group'
  import type QcmList from '../../lib/ts/models/qcmsList'
  import storage from '../../lib/ts/services/storage'
  import utils from '../../lib/ts/services/utils'
  import camera from '../../lib/ts/services/camera'

  onMount(() => {
    QCMCamOptions($groups, $qcms)
  })

    async function QCMCamOptions (groups: Group[], qcms: QcmList): Promise<void> {
      const $selectCameraChoice = document.getElementById('selectCameraChoice') as HTMLSelectElement
      if ($selectCameraChoice.childNodes.length < 1) {
        await refreshCamerasList($selectCameraChoice)
      }
      const promises = [
        storage.db.store_data.get('QCMCamlatestSelectedGroup'),
        storage.db.store_data.get('QCMCamlatestSelectedQCM')
      ]
      Promise.all(promises).then((values) => {
        const latestSelectedGroup = values[0].data
        const latestSelectedQCM = values[1].data
        const $selectGroup = utils.DOM.getById('select-group-choice')
        const $selectQCM = utils.DOM.getById('select-qcm-choice') as HTMLSelectElement
        const $selectQCM0 = utils.DOM.getById('select-qcm-choice0') as HTMLSelectElement
        if ($selectGroup !== null && $selectQCM !== null) {
          $selectGroup.innerHTML = ''
          $selectQCM.innerHTML = ''
          $selectQCM0.innerHTML = ''
          for (const group of groups) {
            const option = utils.DOM.createOption({ value: String(group.id), text: group.name })
            if (latestSelectedGroup === group.id) option.selected = true
            option.onclick = () => {
              currentGroup.set(group)
              storage.db.store_data.put({ uid: 'QCMCamlatestSelectedGroup', data: group.id })
            }
            $selectGroup.appendChild(option)
          }
          const $nbQuestions = utils.DOM.getById('qcm-nb-slides')
          const $nbQuestions0 = utils.DOM.getById('qcm-nb-slides0')
          let nbOfQuestions = 0
          let nbOfQuestions0 = 0
          for (const qcm of qcms.list) {
            const option = utils.DOM.createOption({ value: qcm[0], text: qcm[1] })
            const option0 = utils.DOM.createOption({ value: qcm[0], text: qcm[1] })
            option.dataset.nbOfQuestions = String(qcm[3])
            option0.dataset.nbOfQuestions = String(qcm[3])
            if (latestSelectedQCM === qcm[0]) {
              option.selected = true
              nbOfQuestions = qcm[3]
            }
            if ($nbQuestions !== null) $nbQuestions.innerText = '(' + String(nbOfQuestions) + ')'

            option.onclick = () => {
              nbOfQuestions = 0
              storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: qcm[0] })
              // mise à jour du nombre de questions
              if ($nbQuestions !== null) {
                $selectQCM.querySelectorAll('option').forEach((oneOption) => {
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
              if ($nbQuestions0 !== null) {
                $selectQCM0.querySelectorAll('option').forEach((oneOption) => {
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
            $selectQCM.appendChild(option)
            $selectQCM0.appendChild(option0)
          }
        }
      }).catch(error => {
        console.log(error)
        const $selectGroup = utils.DOM.getById('select-group-choice')
        const $selectQCM = utils.DOM.getById('select-qcm-choice')
        if ($selectGroup !== null && $selectQCM !== null) {
          $selectGroup.innerHTML = ''
          $selectQCM.innerHTML = ''
          for (const group of groups) {
            const option = utils.DOM.createOption({ value: group.name, text: group.name })
            option.onclick = () => { storage.db.store_data.put({ uid: 'QCMCamlatestSelectedGroup', data: group.name }) }
            $selectGroup.appendChild(option)
          }
          for (const qcm of qcms.list) {
            const option = utils.DOM.createOption({ value: qcm[0], text: qcm[1] })
            option.onclick = () => { storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: qcm[0] }) }
            $selectQCM.appendChild(option)
          }
        }
      })
    }

  async function refreshCamerasList (container?: HTMLSelectElement): Promise<void> {
    if (container === undefined) {
      container = utils.DOM.getById('selectCameraChoice') as HTMLSelectElement
    }
    await camera.detect().then((data) => {
      if (container !== null) {
        container.innerHTML = '<option value="-1">Pas de caméra</option>'
        if (typeof data !== 'string') {
          data.forEach(element => {
            const option = utils.DOM.createOption({ text: element[1], value: String(element[2]) })
            container.appendChild(option)
          })
        } else {
          alert(data)
        }
        container.onchange = () => {
          camera.setSource(Number(container.value))
          const $cameraVideo = document.getElementById('videotest') as HTMLVideoElement
          if ($cameraVideo !== null) {
            camera.start($cameraVideo)
          }
        }
      }
    })
  }
</script>

{#if $currentAction === 'play'}
  <ShowPlay />
{:else}
  <ShowSettings
    {refreshCamerasList}
  />
{/if}
