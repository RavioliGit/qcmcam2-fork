export type ImportChoice = 'import' | 'update' | 'replace' | 'cancel'

export async function askImportChoice (hasExistingGroups: boolean): Promise<ImportChoice> {
  return await new Promise<ImportChoice>((resolve) => {
    const overlay = document.createElement('div')
    overlay.className = 'modal is-active'
    const buttonsHtml = hasExistingGroups
      ? `
        <button class="button is-info mx-2" data-choice="update">Mettre à jour</button>
        <button class="button is-warning mx-2" data-choice="replace">Remplacer</button>
        <button class="button is-danger is-outlined mx-2" data-choice="cancel">Annuler</button>
      `
      : `
        <button class="button is-success mx-2" data-choice="import">Importer</button>
        <button class="button is-danger is-outlined mx-2" data-choice="cancel">Annuler</button>
      `
    const message = hasExistingGroups
      ? '<p>Des groupes existent déjà dans la bibliothèque.</p><p class="mt-2"><strong>Mettre à jour</strong> : ajoute les nouveaux élèves et retire ceux qui ne sont plus présents dans les données importées.<br><strong>Remplacer</strong> : supprime tous les groupes actuels puis importe les nouveaux.</p>'
      : '<p>Importer les groupes trouvés dans le fichier ?</p>'
    overlay.innerHTML = `
      <div class="modal-background"></div>
      <div class="modal-card">
        <header class="modal-card-head">
          <p class="modal-card-title">Import de groupes</p>
        </header>
        <section class="modal-card-body">${message}</section>
        <footer class="modal-card-foot">${buttonsHtml}</footer>
      </div>
    `
    document.body.appendChild(overlay)
    const cleanup = (choice: ImportChoice): void => {
      document.body.removeChild(overlay)
      resolve(choice)
    }
    overlay.querySelectorAll('button[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cleanup(btn.getAttribute('data-choice') as ImportChoice)
      })
    })
    overlay.querySelector('.modal-background')?.addEventListener('click', () => { cleanup('cancel') })
  })
}
