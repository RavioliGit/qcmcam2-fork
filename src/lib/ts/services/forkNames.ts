// [fork Primaria] Ajusta el tamaño de las fichas de nombres (modo normal) para que
// quepan todos los alumnos en la columna derecha sin tener que hacer scroll.

const MAX = 1.2 // rem
const MIN = 0.55

let installed = false

export function fitNames (): void {
  const show = document.getElementById('QCMCamShow')
  const box = document.getElementById('participant-container')
  const list = document.getElementById('participant-list')
  if (show === null || box === null || list === null) return
  if (show.classList.contains('double') || show.classList.contains('duel') || show.classList.contains('is-hidden')) {
    list.style.fontSize = ''
    return
  }
  let size = MAX
  list.style.fontSize = size + 'rem'
  while (size > MIN && box.scrollHeight > box.clientHeight + 1) {
    size = Math.round((size - 0.05) * 100) / 100
    list.style.fontSize = size + 'rem'
  }
}

export function scheduleFitNames (): void {
  if (!installed) {
    installed = true
    window.addEventListener('resize', () => { fitNames() })
    // la columna cambia de alto sin redimensionar la ventana (p. ej. al
    // desaparecer «Parar tiempo» o el recuadro del QR)
    const box = document.getElementById('participant-container')
    if (box !== null && typeof ResizeObserver !== 'undefined') {
      let lastHeight = 0
      new ResizeObserver(() => {
        if (box.clientHeight !== lastHeight) {
          lastHeight = box.clientHeight
          fitNames()
        }
      }).observe(box)
    }
  }
  requestAnimationFrame(() => { fitNames() })
}
