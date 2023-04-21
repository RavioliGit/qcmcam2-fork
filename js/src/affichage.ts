const affichage = {
  showTab: function (id: string) {
    if (id === undefined) return
    // hide all tabs
    document.querySelectorAll('.tab').forEach(el => {
      el.classList.add('w3-hide')
    })
    const elem = document.getElementById(id)
    if (elem !== null)elem.classList.remove('w3-hide')
  }
}

export { affichage as default }
