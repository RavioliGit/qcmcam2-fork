<script lang="ts">
  import { onMount } from 'svelte'
  import { loadLibraries, addLibraryByLink, removeLibrary, renameLibrary, type Library } from '../../lib/ts/services/nextcloudLibraries'
  import {
    loadPersonalStorage, savePersonalStorage, clearPersonalStorage,
    loadPassword, savePassword, forgetPassword, isPasswordRemembered, testConnection,
    sendGroupsBackup, fetchGroupsBackup, sendSessionsBackup, restoreSessionsBackup,
    GROUPS_BACKUP_FILE, SESSIONS_BACKUP_FILE,
    type PersonalStorageConfig
  } from '../../lib/ts/services/nextcloudUserStorage'
  import { listFolder, NextcloudError } from '../../lib/ts/services/nextcloudClient'
  import GroupModel from '../../lib/ts/models/group'
  import { groups } from '../../lib/ts/services/store'
  import LibraryBrowser from './LibraryBrowser.svelte'

  let libraries: Library[] = []
  let selectedLibrary: Library | null = null
  let showAddForm = false
  let newLibraryUrl = ''
  let newLibraryName = ''
  let addError = ''

  // Stockage personnel — un seul dossier de sauvegarde configurable (v1),
  // voir docs/specs/nextcloud-user-storage.md.
  let personalStorage: PersonalStorageConfig | null = null
  let cachedPassword = ''
  let connectionWritable = true
  let personalBrowsing = false
  let showPersonalForm = false
  let personalUrlInput = ''
  let personalPasswordInput = ''
  let rememberPassword = false
  let personalError = ''
  let testingConnection = false

  $: personalLibrary = personalStorage !== null
    ? { id: personalStorage.token, name: 'Votre dossier de sauvegarde', instance: personalStorage.instance, token: personalStorage.token, builtin: false }
    : null

  onMount(() => {
    void refreshLibraries()
    void refreshPersonalStorage()
  })

  async function refreshPersonalStorage (): Promise<void> {
    personalStorage = await loadPersonalStorage()
    cachedPassword = loadPassword()
    rememberPassword = isPasswordRemembered()
    await refreshRootBackupFiles()
  }

  // Présence de groupes.json/sessions.json à la racine du dossier — voir
  // docs/specs/nextcloud-user-storage-extensions.md, point 1.
  let rootBackupFiles = new Set<string>()

  async function refreshRootBackupFiles (): Promise<void> {
    const share = personalShare()
    if (share === null) {
      rootBackupFiles = new Set()
      return
    }
    try {
      const entries = await listFolder(share, '')
      rootBackupFiles = new Set(entries.filter((e) => !e.isFolder).map((e) => e.name))
    } catch (e) {
      rootBackupFiles = new Set()
    }
  }

  function reasonToMessage (reason: 'unauthorized' | 'not-found' | 'network'): string {
    if (reason === 'unauthorized') return 'Mot de passe incorrect.'
    if (reason === 'not-found') return "Ce partage n'est plus accessible (lien invalide ou supprimé)."
    return 'Le proxy est injoignable, réessayez plus tard.'
  }

  async function onConnectPersonalStorage (): Promise<void> {
    personalError = ''
    testingConnection = true
    try {
      const config = await savePersonalStorage(personalUrlInput.trim())
      const result = await testConnection({ instance: config.instance, token: config.token, password: personalPasswordInput })
      if (!result.ok) {
        personalError = reasonToMessage(result.reason)
        testingConnection = false
        return
      }
      savePassword(personalPasswordInput, rememberPassword)
      personalStorage = config
      cachedPassword = personalPasswordInput
      connectionWritable = result.writable
      personalPasswordInput = ''
      showPersonalForm = false
      await refreshRootBackupFiles()
    } catch (e) {
      personalError = e instanceof Error ? e.message : 'Impossible de configurer ce dossier.'
    }
    testingConnection = false
  }

  async function onReconnectPersonalStorage (): Promise<void> {
    if (personalStorage === null) return
    personalError = ''
    testingConnection = true
    try {
      const result = await testConnection({ instance: personalStorage.instance, token: personalStorage.token, password: personalPasswordInput })
      if (!result.ok) {
        personalError = reasonToMessage(result.reason)
        testingConnection = false
        return
      }
      savePassword(personalPasswordInput, rememberPassword)
      cachedPassword = personalPasswordInput
      connectionWritable = result.writable
      personalPasswordInput = ''
      await refreshRootBackupFiles()
    } catch (e) {
      personalError = 'Impossible de se connecter, réessayez plus tard.'
    }
    testingConnection = false
  }

  function onDisconnectPersonalStorage (): void {
    forgetPassword()
    cachedPassword = ''
    rememberPassword = false
    personalBrowsing = false
    rootBackupFiles = new Set()
  }

  async function onForgetPersonalStorage (): Promise<void> {
    if (!confirm('Oublier ce dossier de sauvegarde ? Le lien et le mot de passe enregistrés seront supprimés de cet appareil.')) return
    await clearPersonalStorage()
    personalStorage = null
    cachedPassword = ''
    rememberPassword = false
    personalBrowsing = false
    showPersonalForm = false
    rootBackupFiles = new Set()
  }

  let backupBusy = false

  function personalShare (): { instance: string, token: string, password: string } | null {
    if (personalStorage === null || cachedPassword === '') return null
    return { instance: personalStorage.instance, token: personalStorage.token, password: cachedPassword }
  }

  // Sauvegarde/restauration des groupes et des stats à la racine du
  // dossier de sauvegarde — voir
  // docs/specs/nextcloud-user-storage-extensions.md, point 1.
  async function onSaveGroups (): Promise<void> {
    const share = personalShare()
    if (share === null) return
    backupBusy = true
    try {
      await sendGroupsBackup(share, JSON.stringify($groups, null, 2))
      rootBackupFiles = new Set(rootBackupFiles).add(GROUPS_BACKUP_FILE)
      alert('Groupes sauvegardés dans votre dossier de sauvegarde (groupes.json).')
    } catch (e) {
      alert(e instanceof NextcloudError ? e.message : 'Impossible de sauvegarder les groupes.')
    }
    backupBusy = false
  }

  async function onRestoreGroups (): Promise<void> {
    const share = personalShare()
    if (share === null) return
    backupBusy = true
    try {
      const content = await fetchGroupsBackup(share)
      // Group.import() gère déjà son propre dialogue remplacer/fusionner/
      // annuler (askImportChoice) — même mécanisme que l'import JSON de
      // groupes existant (Group.svelte/ModalImportGroups.svelte).
      const result = await GroupModel.import(content, $groups)
      if (!result[1]) {
        alert("Ce fichier n'est pas une sauvegarde de groupes QCMCam valide.")
      } else {
        groups.set(result[0])
      }
    } catch (e) {
      alert(e instanceof NextcloudError ? e.message : 'Impossible de restaurer les groupes.')
    }
    backupBusy = false
  }

  async function onSaveSessions (): Promise<void> {
    const share = personalShare()
    if (share === null) return
    backupBusy = true
    try {
      await sendSessionsBackup(share)
      rootBackupFiles = new Set(rootBackupFiles).add(SESSIONS_BACKUP_FILE)
      alert('Statistiques sauvegardées dans votre dossier de sauvegarde (sessions.json).')
    } catch (e) {
      alert(e instanceof NextcloudError ? e.message : 'Impossible de sauvegarder les statistiques.')
    }
    backupBusy = false
  }

  async function onRestoreSessions (): Promise<void> {
    const share = personalShare()
    if (share === null) return
    if (!confirm('Restaurer les statistiques va remplacer tout votre historique de sessions local. Continuer ?')) return
    backupBusy = true
    try {
      const count = await restoreSessionsBackup(share)
      alert(count + ' session(s) restaurée(s).')
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Impossible de restaurer les statistiques.')
    }
    backupBusy = false
  }

  async function refreshLibraries (): Promise<void> {
    libraries = await loadLibraries()
  }

  async function onAddLibrary (): Promise<void> {
    addError = ''
    try {
      await addLibraryByLink(newLibraryUrl, newLibraryName)
      newLibraryUrl = ''
      newLibraryName = ''
      showAddForm = false
      await refreshLibraries()
    } catch (e) {
      addError = e instanceof Error ? e.message : "Impossible d'ajouter cette bibliothèque."
    }
  }

  async function onRemoveLibrary (library: Library): Promise<void> {
    if (!confirm('Retirer la bibliothèque "' + library.name + '" ?')) return
    await removeLibrary(library.id)
    await refreshLibraries()
  }

  async function onRenameLibrary (library: Library): Promise<void> {
    const newName = prompt('Nouveau nom pour "' + library.name + '" :', library.name)
    if (newName === null) return
    await renameLibrary(library.id, newName)
    await refreshLibraries()
  }
</script>

<div class="tab">
  {#if personalBrowsing && personalLibrary !== null}
    <div class="p-3">
      <LibraryBrowser
        library={personalLibrary}
        writable={true}
        password={cachedPassword}
        on:back={() => { personalBrowsing = false }}
      />
    </div>
  {:else if selectedLibrary !== null}
    <div class="p-3">
      <LibraryBrowser
        library={selectedLibrary}
        on:back={() => { selectedLibrary = null }}
      />
    </div>
  {:else}
    <div class="p-3">
      <h2 class="title">Votre dossier de sauvegarde</h2>
      <p class="mb-4">
        Sauvegardez vos QCM sur un dossier Nuage Education que vous contrôlez, partagé par lien avec mot de passe et droit de dépôt. Votre mot de passe n'est jamais stocké sur QCMCam, mais localement sur votre appareil et utilisé uniquement pour se reconnecter à ce dossier.
      </p>

      {#if personalStorage === null}
        {#if showPersonalForm}
          <div class="box" style="max-width: 32em;">
            <div class="field">
              <label class="label" for="personal-share-url">Lien de partage Nextcloud</label>
              <input
                id="personal-share-url"
                class="input"
                type="text"
                placeholder="https://<instance>/s/<jeton>"
                bind:value={personalUrlInput}
              >
            </div>
            <div class="field">
              <label class="label" for="personal-share-password">Mot de passe du partage</label>
              <input
                id="personal-share-password"
                class="input"
                type="password"
                bind:value={personalPasswordInput}
              >
            </div>
            <div class="field">
              <label class="checkbox">
                <input type="checkbox" bind:checked={rememberPassword}>
                Retenir le mot de passe sur cet appareil (déconseillé sur un poste partagé)
              </label>
            </div>
            {#if personalError !== ''}
              <p class="has-text-danger mb-2">{personalError}</p>
            {/if}
            <div class="field is-grouped">
              <button class="button is-link" disabled={testingConnection} on:click={() => { void onConnectPersonalStorage() }}>
                {testingConnection ? 'Connexion…' : 'Se connecter'}
              </button>
              <button class="button" on:click={() => { showPersonalForm = false; personalError = '' }}>Annuler</button>
            </div>
          </div>
        {:else}
          <button class="button" on:click={() => { showPersonalForm = true }}>
            <i class="ri-add-line"></i>&nbsp;Configurer mon dossier de sauvegarde
          </button>
        {/if}
      {:else if cachedPassword === ''}
        <div class="box" style="max-width: 32em;">
          <p class="mb-2">
            <i class="ri-folder-cloud-line mr-1"></i>{personalStorage.instance}
          </p>
          <p class="has-text-grey mb-3">Mot de passe requis pour se reconnecter à ce dossier.</p>
          <div class="field">
            <label class="label" for="personal-reconnect-password">Mot de passe du partage</label>
            <input
              id="personal-reconnect-password"
              class="input"
              type="password"
              bind:value={personalPasswordInput}
            >
          </div>
          <div class="field">
            <label class="checkbox">
              <input type="checkbox" bind:checked={rememberPassword}>
              Retenir le mot de passe sur cet appareil (déconseillé sur un poste partagé)
            </label>
          </div>
          {#if personalError !== ''}
            <p class="has-text-danger mb-2">{personalError}</p>
          {/if}
          <div class="field is-grouped">
            <button class="button is-link" disabled={testingConnection} on:click={() => { void onReconnectPersonalStorage() }}>
              {testingConnection ? 'Connexion…' : 'Se connecter'}
            </button>
            <button class="button is-danger is-outlined" on:click={() => { void onForgetPersonalStorage() }}>
              Oublier ce dossier
            </button>
          </div>
        </div>
      {:else}
        <div class="box is-flex is-align-items-center is-justify-content-space-between">
          <span>
            <i class="ri-folder-cloud-line mr-1"></i>{personalStorage.instance}
            {#if !connectionWritable}
              <br><span class="has-text-danger is-size-7">Ce partage ne semble pas autoriser le dépôt de fichiers.</span>
            {/if}
          </span>
          <div class="buttons mb-0 library-actions">
            <button class="button is-small" on:click={() => { personalBrowsing = true }}>
              <i class="ri-folder-open-line"></i>&nbsp;Parcourir
            </button>
            <button class="button is-small" title="Se déconnecter (oublier le mot de passe)" on:click={onDisconnectPersonalStorage}>
              <i class="ri-logout-box-line"></i>&nbsp;Déconnecter
            </button>
            <button class="button is-small is-danger is-outlined" title="Oublier ce dossier" on:click={() => { void onForgetPersonalStorage() }}>
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </div>

        <div class="box">
          <p class="mb-2 has-text-weight-semibold">Groupes et statistiques</p>
          <p class="mb-2 is-size-7 has-text-grey">
            {#if rootBackupFiles.has(GROUPS_BACKUP_FILE)}
              <i class="ri-checkbox-circle-line has-text-success"></i> groupes.json présent
            {:else}
              <i class="ri-close-circle-line"></i> groupes.json absent
            {/if}
            &nbsp;·&nbsp;
            {#if rootBackupFiles.has(SESSIONS_BACKUP_FILE)}
              <i class="ri-checkbox-circle-line has-text-success"></i> sessions.json présent
            {:else}
              <i class="ri-close-circle-line"></i> sessions.json absent
            {/if}
          </p>
          <div class="buttons mb-0">
            <button class="button is-small" disabled={backupBusy} on:click={() => { void onSaveGroups() }}>
              <i class="ri-upload-cloud-2-line"></i>&nbsp;Sauvegarder mes groupes
            </button>
            <button class="button is-small" disabled={backupBusy} on:click={() => { void onRestoreGroups() }}>
              <i class="ri-download-cloud-2-line"></i>&nbsp;Restaurer mes groupes
            </button>
            <button class="button is-small" disabled={backupBusy} on:click={() => { void onSaveSessions() }}>
              <i class="ri-upload-cloud-2-line"></i>&nbsp;Sauvegarder mes stats
            </button>
            <button class="button is-small" disabled={backupBusy} on:click={() => { void onRestoreSessions() }}>
              <i class="ri-download-cloud-2-line"></i>&nbsp;Restaurer mes stats
            </button>
          </div>
        </div>
      {/if}
    </div>

    <div class="p-3">
      <h2 class="title">Bibliothèques de QCM</h2>
      <p class="mb-4">
        Parcourez des QCM partagés par d'autres enseignants sur des partages publics du
        « nuage » Apps Éducation (seule plateforme autorisée) et importez-les dans votre
        bibliothèque personnelle.
      </p>

      {#if libraries.length === 0}
        <p class="has-text-grey mb-4">Aucune bibliothèque configurée pour l'instant.</p>
      {:else}
        <ul class="menu-list mb-4 library-list">
          {#each libraries as library (library.id)}
            <li class="is-flex is-align-items-center is-justify-content-space-between mb-2">
              <span>
                <i class="ri-folder-cloud-line mr-1"></i>
                {library.name}
                <span class="has-text-grey is-size-7">({library.instance})</span>
              </span>
              <div class="buttons mb-0 library-actions">
                <button class="button is-small" on:click={() => { selectedLibrary = library }}>
                  <i class="ri-folder-open-line"></i>&nbsp;Parcourir
                </button>
                <button
                  class="button is-small"
                  title="Renommer cette bibliothèque"
                  on:click={() => { void onRenameLibrary(library) }}
                >
                  <i class="ri-edit-line"></i>&nbsp;Renommer
                </button>
                <button
                  class="button is-small is-danger is-outlined"
                  title="Retirer cette bibliothèque"
                  on:click={() => { void onRemoveLibrary(library) }}
                >
                  <i class="ri-delete-bin-line"></i>
                </button>
              </div>
            </li>
          {/each}
        </ul>
      {/if}

      {#if showAddForm}
        <div class="box" style="max-width: 32em;">
          <div class="field">
            <label class="label" for="library-share-url">Lien de partage Nextcloud</label>
            <input
              id="library-share-url"
              class="input"
              type="text"
              placeholder="https://<instance>/s/<jeton>"
              bind:value={newLibraryUrl}
            >
          </div>
          <div class="field">
            <label class="label" for="library-name">Nom affiché (optionnel)</label>
            <input
              id="library-name"
              class="input"
              type="text"
              placeholder="Nom de la bibliothèque"
              bind:value={newLibraryName}
            >
          </div>
          {#if addError !== ''}
            <p class="has-text-danger mb-2">{addError}</p>
          {/if}
          <div class="field is-grouped">
            <button class="button is-link" on:click={() => { void onAddLibrary() }}>Ajouter</button>
            <button class="button" on:click={() => { showAddForm = false; addError = '' }}>Annuler</button>
          </div>
        </div>
      {:else}
        <button class="button" on:click={() => { showAddForm = true }}>
          <i class="ri-add-line"></i>&nbsp;Ajouter une bibliothèque
        </button>
      {/if}
    </div>
  {/if}
</div>

<style>
  /* Bulma applique `.menu-list button { display: block; width: 100% }`
     (pensé pour des entrées de menu cliquables sur toute la ligne) à TOUT
     <button> descendant d'un .menu-list, y compris les boutons d'action
     Parcourir/Renommer/Supprimer ici — spécificité (0,1,1) qui l'emporte
     sur celle du .button de Bulma lui-même (0,1,0), les empilant donc en
     pleine largeur au lieu de les garder côte à côte. Un sélecteur plus
     spécifique (0,3,1) rétablit l'affichage normal des boutons, sans
     toucher au reste de .menu-list. Le gap explicite (plutôt que
     .has-addons, qui les colle bord à bord) donne un espacement visible
     entre chaque bouton.
  */
  :global(ul.library-list .buttons.library-actions) {
    gap: 0.5em;
  }
  :global(ul.library-list .buttons .button) {
    display: inline-flex;
    width: auto;
  }
</style>
