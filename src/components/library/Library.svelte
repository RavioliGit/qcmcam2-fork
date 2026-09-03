<script lang="ts">
  import { onMount } from 'svelte'
  import { loadLibraries, addLibraryByLink, removeLibrary, renameLibrary, type Library } from '../../lib/ts/services/libraries'
  import {
    loadPersonalStorage, savePersonalStorage, clearPersonalStorage, parsePersonalUrl,
    loadPassword, savePassword, forgetPassword, isPasswordRemembered, testConnection, withPassword,
    sendGroupsBackup, fetchGroupsBackup, sendSessionsBackup, restoreSessionsBackup,
    GROUPS_BACKUP_FILE, SESSIONS_BACKUP_FILE,
    type PersonalStorageConfig
  } from '../../lib/ts/services/personalStorage'
  import { listFolder } from '../../lib/ts/services/library/webdav'
  import { providerFor } from '../../lib/ts/services/library/registry'
  import { LibraryError, type WebdavAccess } from '../../lib/ts/services/library/types'
  import GroupModel from '../../lib/ts/models/group'
  import { groups } from '../../lib/ts/services/store'
  import { t, currentLocale } from '../../lib/ts/services/i18n'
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
  let personalUsernameInput = ''
  let personalPasswordInput = ''
  let rememberPassword = false
  let personalError = ''
  let testingConnection = false

  // Mode déduit de l'adresse en cours de saisie : un lien de partage n'a
  // besoin que du mot de passe du partage, une racine WebDAV réclame en plus
  // un identifiant (voir StoredAccess, personalStorage.ts). Recalculé en
  // direct pour que les champs du formulaire apparaissent pendant la saisie
  // plutôt qu'après validation — null tant que l'adresse est absente ou
  // invalide (aucun champ supplémentaire à afficher dans ce cas).
  $: personalMode = parsePersonalUrl(personalUrlInput.trim())?.mode ?? null

  // Étiquette affichée pour le dossier configuré : l'instance pour un
  // partage, l'adresse WebDAV pour un compte (mode 'account', voir
  // personalStorage.ts).
  function personalStorageLabel (config: PersonalStorageConfig): string {
    return config.access.mode === 'share' ? config.access.instance : config.access.baseUrl
  }

  // Vue passée à LibraryBrowser.svelte pour le dossier personnel : seul le
  // nom lui sert de fil d'ariane, jamais une LibrarySource (voir
  // BrowsableLibrary, libraries.ts) — le dossier personnel navigue toujours
  // via `access` (writable=true), jamais via un fournisseur du registre.
  $: personalLibrary = personalStorage !== null
    ? { name: t('library.personalFolder.title') }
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
    const access = personalAccess()
    if (access === null) {
      rootBackupFiles = new Set()
      return
    }
    try {
      const entries = await listFolder(access, '')
      rootBackupFiles = new Set(entries.filter((e) => !e.isFolder).map((e) => e.name))
    } catch (e) {
      rootBackupFiles = new Set()
    }
  }

  function reasonToMessage (reason: 'unauthorized' | 'not-found' | 'network', message?: string): string {
    if (reason === 'unauthorized') return t('library.error.wrongPassword')
    if (reason === 'not-found') return t('library.error.shareNotFound')
    return message ?? t('library.error.network')
  }

  async function onConnectPersonalStorage (): Promise<void> {
    personalError = ''
    testingConnection = true
    try {
      const config = await savePersonalStorage(personalUrlInput.trim(), personalUsernameInput.trim())
      const result = await testConnection(withPassword(config.access, personalPasswordInput))
      if (!result.ok) {
        personalError = reasonToMessage(result.reason, result.message)
        testingConnection = false
        return
      }
      savePassword(personalPasswordInput, rememberPassword)
      personalStorage = config
      cachedPassword = personalPasswordInput
      connectionWritable = result.writable
      personalPasswordInput = ''
      personalUsernameInput = ''
      showPersonalForm = false
      await refreshRootBackupFiles()
    } catch (e) {
      personalError = e instanceof Error ? e.message : t('library.error.configureFolderFailed')
    }
    testingConnection = false
  }

  async function onReconnectPersonalStorage (): Promise<void> {
    if (personalStorage === null) return
    personalError = ''
    testingConnection = true
    try {
      const result = await testConnection(withPassword(personalStorage.access, personalPasswordInput))
      if (!result.ok) {
        personalError = reasonToMessage(result.reason, result.message)
        testingConnection = false
        return
      }
      savePassword(personalPasswordInput, rememberPassword)
      cachedPassword = personalPasswordInput
      connectionWritable = result.writable
      personalPasswordInput = ''
      await refreshRootBackupFiles()
    } catch (e) {
      personalError = t('library.error.connectFailed')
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
    if (!confirm(t('library.confirm.forgetFolder'))) return
    await clearPersonalStorage()
    personalStorage = null
    cachedPassword = ''
    rememberPassword = false
    personalBrowsing = false
    showPersonalForm = false
    rootBackupFiles = new Set()
  }

  let backupBusy = false

  // Accès authentifié courant (mot de passe en mémoire) — null tant que le
  // mot de passe n'a pas été (re)saisi cette session (voir cachedPassword).
  function personalAccess (): WebdavAccess | null {
    if (personalStorage === null || cachedPassword === '') return null
    return withPassword(personalStorage.access, cachedPassword)
  }

  // Sauvegarde/restauration des groupes et des stats à la racine du
  // dossier de sauvegarde — voir
  // docs/specs/nextcloud-user-storage-extensions.md, point 1.
  async function onSaveGroups (): Promise<void> {
    const access = personalAccess()
    if (access === null) return
    backupBusy = true
    try {
      await sendGroupsBackup(access, JSON.stringify($groups, null, 2))
      rootBackupFiles = new Set(rootBackupFiles).add(GROUPS_BACKUP_FILE)
      alert(t('library.alert.groupsSaved'))
    } catch (e) {
      alert(e instanceof LibraryError ? e.message : t('library.error.saveGroupsFailed'))
    }
    backupBusy = false
  }

  async function onRestoreGroups (): Promise<void> {
    const access = personalAccess()
    if (access === null) return
    backupBusy = true
    try {
      const content = await fetchGroupsBackup(access)
      // Group.import() gère déjà son propre dialogue remplacer/fusionner/
      // annuler (askImportChoice) — même mécanisme que l'import JSON de
      // groupes existant (Group.svelte/ModalImportGroups.svelte).
      const result = await GroupModel.import(content, $groups)
      if (!result[1]) {
        alert(t('library.error.groupsBackupInvalid'))
      } else {
        groups.set(result[0])
      }
    } catch (e) {
      alert(e instanceof LibraryError ? e.message : t('library.error.restoreGroupsFailed'))
    }
    backupBusy = false
  }

  async function onSaveSessions (): Promise<void> {
    const access = personalAccess()
    if (access === null) return
    backupBusy = true
    try {
      await sendSessionsBackup(access)
      rootBackupFiles = new Set(rootBackupFiles).add(SESSIONS_BACKUP_FILE)
      alert(t('library.alert.sessionsSaved'))
    } catch (e) {
      alert(e instanceof LibraryError ? e.message : t('library.error.saveSessionsFailed'))
    }
    backupBusy = false
  }

  async function onRestoreSessions (): Promise<void> {
    const access = personalAccess()
    if (access === null) return
    if (!confirm(t('library.confirm.restoreSessions'))) return
    backupBusy = true
    try {
      const count = await restoreSessionsBackup(access)
      alert(t('library.alert.sessionsRestored', { count }))
    } catch (e) {
      alert(e instanceof Error ? e.message : t('library.error.restoreSessionsFailed'))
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
      addError = e instanceof Error ? e.message : t('library.error.addLibraryFailed')
    }
  }

  async function onRemoveLibrary (library: Library): Promise<void> {
    if (!confirm(t('library.confirm.removeLibrary', { name: library.name }))) return
    await removeLibrary(library.id)
    await refreshLibraries()
  }

  async function onRenameLibrary (library: Library): Promise<void> {
    const newName = prompt(t('library.prompt.renameLibrary', { name: library.name }), library.name)
    if (newName === null) return
    await renameLibrary(library.id, newName)
    await refreshLibraries()
  }

  // Étiquette d'instance affichée à côté du nom de la bibliothèque : l'hôte
  // pour WebDAV/Nextcloud (source.instance), le dépôt (« user/repo ») pour
  // les fournisseurs git — chacun via son defaultName(), seul capable de
  // distinguer deux bibliothèques du même fournisseur.
  function sourceLabel (source: Library['source']): string {
    return source.provider === 'nextcloud' || source.provider === 'webdav'
      ? source.instance
      : providerFor(source).defaultName(source)
  }
</script>

{#key $currentLocale}
<div class="tab">
  {#if personalBrowsing && personalLibrary !== null}
    <div class="p-3">
      <LibraryBrowser
        library={personalLibrary}
        writable={true}
        access={personalAccess() ?? undefined}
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
      <h2 class="title">{t('library.personalFolder.title')}</h2>
      <p class="mb-4">
        {t('library.personalFolder.description')}
      </p>

      {#if personalStorage === null}
        {#if showPersonalForm}
          <div class="box" style="max-width: 32em;">
            <div class="field">
              <label class="label" for="personal-share-url">{t('library.form.personalUrlLabel')}</label>
              <input
                id="personal-share-url"
                class="input"
                type="text"
                placeholder={t('library.form.personalUrlPlaceholder')}
                bind:value={personalUrlInput}
              >
              <p class="help">{t('library.form.personalUrlHint')}</p>
            </div>
            {#if personalMode === 'account'}
              <div class="field">
                <label class="label" for="personal-username">{t('library.personal.username')}</label>
                <input
                  id="personal-username"
                  class="input"
                  type="text"
                  autocomplete="username"
                  bind:value={personalUsernameInput}
                >
              </div>
              <p class="help">{t('library.personal.accountUrlHint')}</p>
              <p class="help is-warning">{t('library.personal.appPasswordWarning')}</p>
            {/if}
            <div class="field">
              <label class="label" for="personal-share-password">{t('library.form.sharePasswordLabel')}</label>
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
                {t('library.form.rememberPassword')}
              </label>
            </div>
            {#if personalError !== ''}
              <p class="has-text-danger mb-2">{personalError}</p>
            {/if}
            <div class="field is-grouped">
              <button class="button is-link" disabled={testingConnection} on:click={() => { void onConnectPersonalStorage() }}>
                {testingConnection ? t('library.form.connecting') : t('library.form.connect')}
              </button>
              <button class="button" on:click={() => { showPersonalForm = false; personalError = '' }}>{t('library.common.cancel')}</button>
            </div>
          </div>
        {:else}
          <button class="button" on:click={() => { showPersonalForm = true }}>
            <i class="ri-add-line"></i>&nbsp;{t('library.personalFolder.configureButton')}
          </button>
        {/if}
      {:else if cachedPassword === ''}
        <div class="box" style="max-width: 32em;">
          <p class="mb-2">
            <i class="ri-folder-cloud-line mr-1"></i>{personalStorageLabel(personalStorage)}
          </p>
          <p class="has-text-grey mb-3">{t('library.personalFolder.passwordRequired')}</p>
          {#if personalStorage.access.mode === 'account'}
            <p class="help is-warning mb-3">{t('library.personal.appPasswordWarning')}</p>
          {/if}
          <div class="field">
            <label class="label" for="personal-reconnect-password">{t('library.form.sharePasswordLabel')}</label>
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
              {t('library.form.rememberPassword')}
            </label>
          </div>
          {#if personalError !== ''}
            <p class="has-text-danger mb-2">{personalError}</p>
          {/if}
          <div class="field is-grouped">
            <button class="button is-link" disabled={testingConnection} on:click={() => { void onReconnectPersonalStorage() }}>
              {testingConnection ? t('library.form.connecting') : t('library.form.connect')}
            </button>
            <button class="button is-danger is-outlined" on:click={() => { void onForgetPersonalStorage() }}>
              {t('library.personalFolder.forgetButton')}
            </button>
          </div>
        </div>
      {:else}
        <div class="box is-flex is-align-items-center is-justify-content-space-between">
          <span>
            <i class="ri-folder-cloud-line mr-1"></i>{personalStorageLabel(personalStorage)}
            {#if !connectionWritable}
              <br><span class="has-text-danger">{t('library.personalFolder.readOnlyWarning')}</span>
            {/if}
          </span>
          <div class="buttons mb-0">
            <button class="button" on:click={() => { personalBrowsing = true }}>
              <i class="ri-folder-open-line"></i>&nbsp;{t('library.common.browse')}
            </button>
            <button class="button" title={t('library.personalFolder.disconnectTitle')} on:click={onDisconnectPersonalStorage}>
              <i class="ri-logout-box-line"></i>&nbsp;{t('library.personalFolder.disconnectButton')}
            </button>
            <button class="button is-danger is-outlined" title={t('library.personalFolder.forgetButton')} on:click={() => { void onForgetPersonalStorage() }}>
              <i class="ri-delete-bin-line"></i>
            </button>
          </div>
        </div>

        <div class="box">
          <p class="mb-2 has-text-weight-semibold">{t('library.backup.title')}</p>
          <p class="mb-2 has-text-grey">
            {#if rootBackupFiles.has(GROUPS_BACKUP_FILE)}
              <i class="ri-checkbox-circle-line has-text-success"></i> {t('library.backup.groupsPresent')}
            {:else}
              <i class="ri-close-circle-line"></i> {t('library.backup.groupsAbsent')}
            {/if}
            &nbsp;·&nbsp;
            {#if rootBackupFiles.has(SESSIONS_BACKUP_FILE)}
              <i class="ri-checkbox-circle-line has-text-success"></i> {t('library.backup.sessionsPresent')}
            {:else}
              <i class="ri-close-circle-line"></i> {t('library.backup.sessionsAbsent')}
            {/if}
          </p>
          <div class="buttons mb-0">
            <button class="button" disabled={backupBusy} on:click={() => { void onSaveGroups() }}>
              <i class="ri-upload-cloud-2-line"></i>&nbsp;{t('library.backup.saveGroups')}
            </button>
            <button class="button" disabled={backupBusy} on:click={() => { void onRestoreGroups() }}>
              <i class="ri-download-cloud-2-line"></i>&nbsp;{t('library.backup.restoreGroups')}
            </button>
            <button class="button" disabled={backupBusy} on:click={() => { void onSaveSessions() }}>
              <i class="ri-upload-cloud-2-line"></i>&nbsp;{t('library.backup.saveStats')}
            </button>
            <button class="button" disabled={backupBusy} on:click={() => { void onRestoreSessions() }}>
              <i class="ri-download-cloud-2-line"></i>&nbsp;{t('library.backup.restoreStats')}
            </button>
          </div>
        </div>
      {/if}
    </div>

    <div class="p-3">
      <h2 class="title">{t('library.shared.title')}</h2>
      <p class="mb-4">
        {t('library.shared.description')}
      </p>

      {#if libraries.length === 0}
        <p class="has-text-grey mb-4">{t('library.shared.empty')}</p>
      {:else}
        <!-- Pas de .menu-list ici : Bulma y écrase l'apparence de TOUT
             <button> descendant (reset `border: none; background: none;
             padding: 0`, puis `padding: 0.5em 0.75em; width: 100%`), ce qui
             rendait les boutons d'action Parcourir/Renommer/Supprimer plus
             petits et sans bordure que ceux du dossier de sauvegarde. La
             liste n'avait besoin d'aucun style de menu : un <ul> nu suffit
             (`ul { list-style: none }` est déjà global). -->
        <ul class="mb-4">
          {#each libraries as library (library.id)}
            <li class="is-flex is-align-items-center is-justify-content-space-between mb-2">
              <span>
                <i class="ri-folder-cloud-line mr-1"></i>
                {library.name}
                <span class="has-text-grey is-size-7">({sourceLabel(library.source)})</span>
              </span>
              <div class="buttons mb-0">
                <button class="button" on:click={() => { selectedLibrary = library }}>
                  <i class="ri-folder-open-line"></i>&nbsp;{t('library.common.browse')}
                </button>
                <button
                  class="button"
                  title={t('library.shared.renameTitle')}
                  on:click={() => { void onRenameLibrary(library) }}
                >
                  <i class="ri-edit-line"></i>&nbsp;{t('library.shared.renameButton')}
                </button>
                <button
                  class="button is-danger is-outlined"
                  title={t('library.shared.removeTitle')}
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
            <label class="label" for="library-share-url">{t('library.form.libraryUrlLabel')}</label>
            <input
              id="library-share-url"
              class="input"
              type="text"
              placeholder={t('library.form.libraryUrlPlaceholder')}
              bind:value={newLibraryUrl}
            >
            <p class="help">{@html t('library.form.libraryUrlHint')}</p>
          </div>
          <div class="field">
            <label class="label" for="library-name">{t('library.shared.nameLabel')}</label>
            <input
              id="library-name"
              class="input"
              type="text"
              placeholder={t('library.shared.namePlaceholder')}
              bind:value={newLibraryName}
            >
          </div>
          {#if addError !== ''}
            <p class="has-text-danger mb-2">{addError}</p>
          {/if}
          <div class="field is-grouped">
            <button class="button is-link" on:click={() => { void onAddLibrary() }}>{t('library.shared.addButton')}</button>
            <button class="button" on:click={() => { showAddForm = false; addError = '' }}>{t('library.common.cancel')}</button>
          </div>
        </div>
      {:else}
        <button class="button" on:click={() => { showAddForm = true }}>
          <i class="ri-add-line"></i>&nbsp;{t('library.shared.addLibraryButton')}
        </button>
      {/if}
    </div>
  {/if}
</div>
{/key}
