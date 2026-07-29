import { goToView } from './navigation'
import utils from './utils'
import { t } from './i18n'

export function showModal (id: string) {
  utils.DOM.addClass(id, 'is-active')
  if (id === 'qm-settings') {
    navigator.storage.estimate().then(({ usage, quota }) => {
      const used = ((usage ?? 0) / (quota ?? 1)) * 100
      if (used > 90) {
        alert(t('settings.storageQuotaWarning'))
      }
      const progress = document.getElementById('storagesize') as HTMLElement
      if (progress !== null) progress.innerHTML = used.toFixed(2)
    }).catch(() => { console.log('Error while getting storage usage') })
  }
}

export function hideModal (domEl: Element | null) {
  if (domEl !== null) {
    domEl.classList.remove('is-active')
    if (domEl.id === 'qm-diaporama-selection') {
      hideQCMCamShow()
    }
  }
}

export function hideQCMCamShow () {
  utils.DOM.addClass('QCMCamShow', 'is-hidden')
  utils.DOM.removeClass('show-settings', 'is-hidden')
  const qcmContainer = utils.DOM.getById('qcm-container')
  if (qcmContainer !== null) qcmContainer.innerHTML = ''
}
