// [fork Primaria] Lista de fichas que sustituye visualmente a un <select multiple>.
// El <select> original sigue en la página (oculto) y es el que leen el resto de
// funciones: aquí solo se cambian option.selected y se llama a option.onclick, igual
// que haría un clic en la lista nativa.
//   · clic en la ficha → elige solo esa
//   · clic en el círculo (o Ctrl/Mayús + clic) → la añade o la quita

import { t } from './i18n'

export function forkPicker (select: HTMLSelectElement, opts: { countKey?: string } = {}): { destroy: () => void } {
  const box = document.createElement('div')
  box.className = 'fork-picker'
  box.setAttribute('role', 'listbox')
  box.setAttribute('aria-multiselectable', 'true')
  select.classList.add('fork-picker-native')
  select.after(box)

  function render (): void {
    box.innerHTML = ''
    const options = [...select.options]
    if (options.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'fork-picker-empty'
      empty.textContent = '—'
      box.appendChild(empty)
    }
    for (const option of options) {
      const item = document.createElement('div')
      item.className = 'fork-picker-item' + (option.selected ? ' is-selected' : '')
      item.setAttribute('role', 'option')
      item.setAttribute('aria-selected', String(option.selected))
      item.tabIndex = 0
      const check = document.createElement('button')
      check.type = 'button'
      check.className = 'fork-picker-check'
      check.title = t('fork.picker.add')
      check.innerHTML = option.selected ? '<i class="ri-check-line"></i>' : '<i class="ri-add-line"></i>'
      const label = document.createElement('span')
      label.className = 'fork-picker-label'
      label.textContent = option.text
      item.append(check, label)
      const n = option.dataset.nbOfQuestions
      if (opts.countKey !== undefined && n !== undefined) {
        const badge = document.createElement('span')
        badge.className = 'fork-picker-badge'
        badge.textContent = t(opts.countKey, { n })
        item.appendChild(badge)
      }
      const choose = (add: boolean): void => {
        if (add) {
          option.selected = !option.selected
        } else {
          for (const o of select.options) o.selected = o === option
        }
        option.onclick?.call(option, new PointerEvent('click'))
        select.dispatchEvent(new Event('change', { bubbles: true }))
        render()
      }
      check.onclick = (e) => { e.stopPropagation(); choose(true) }
      item.onclick = (e) => { choose(e.ctrlKey || e.metaKey || e.shiftKey) }
      item.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(e.ctrlKey || e.metaKey || e.shiftKey) }
      }
      box.appendChild(item)
    }
  }

  const observer = new MutationObserver(() => { render() })
  observer.observe(select, { childList: true, subtree: true, attributes: true })
  select.addEventListener('change', render)
  render()

  return {
    destroy () {
      observer.disconnect()
      select.removeEventListener('change', render)
      box.remove()
      select.classList.remove('fork-picker-native')
    }
  }
}
