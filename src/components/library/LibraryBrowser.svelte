<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte'
  import type { Library } from '../../lib/ts/services/libraries'
  import { listFolder, looksLikeQcmFile, deleteFile, nextcloudListCacheKey, NEXTCLOUD_LIST_CACHE_TTL_MS, NextcloudError, type NextcloudEntry } from '../../lib/ts/services/nextcloudClient'
  import { shareAccess } from '../../lib/ts/services/library/webdav'
  import type { WebdavAccess } from '../../lib/ts/services/library/types'
  import { sendQcmToPersonalStorage, GROUPS_BACKUP_FILE, SESSIONS_BACKUP_FILE } from '../../lib/ts/services/nextcloudUserStorage'
  import { sectionFolderPath, sectionLabel } from '../../lib/ts/services/sections'
  import storage from '../../lib/ts/services/storage'
  import { qcms, sections } from '../../lib/ts/services/store'
  import QcmModel from '../../lib/ts/models/qcm'
  import type { entry as QcmEntry } from '../../lib/ts/models/qcmsList'
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  import LibraryPreview from './LibraryPreview.svelte'

  export let library: Library
  // Mode écriture (stockage personnel uniquement) : envoi/suppression de
  // fichiers en plus de la navigation/prévisualisation en lecture seule
  // partagée avec la bibliothèque commune — voir
  // docs/specs/nextcloud-user-storage.md.
  export let writable = false
  export let password: string | undefined = undefined

  const dispatch = createEventDispatcher<{ back: void }>()

  let currentPath = ''
  let entries: NextcloudEntry[] = []
  let loading = false
  let errorMessage = ''
  let selectedFile: NextcloudEntry | null = null

  let selectedQcmId = ''
  let sending = false
  let sendError = ''
  let deletingPath = ''

  // shareAccess() est typé WebdavAccess (mode 'share' ou 'account') mais ne
  // construit jamais que 'share' à partir d'une LibrarySource — narrowing
  // explicite pour rester compatible avec nextcloudListCacheKey() et
  // sendQcmToPersonalStorage(), qui n'acceptent que ce mode. shareAccess()
  // lève une LibraryError (alias NextcloudError ici) si la source n'est pas
  // WebDAV/Nextcloud — LibraryBrowser ne sait encore parcourir que cette
  // forme d'arborescence à plat (les fournisseurs git de la tâche 12 n'ont
  // pas cette forme).
  $: share = shareAccess(library.source, password) as Extract<WebdavAccess, { mode: 'share' }>

  $: crumbs = breadcrumbSegments(currentPath)

  onMount(() => { void load('') })

  function cacheKey (path: string): string {
    return nextcloudListCacheKey(share, path)
  }

  // Fichiers internes de sauvegarde groupes/stats (racine du dossier
  // personnel) : jamais des QCM, jamais à afficher/importer ici — voir
  // « Groupes et statistiques » dans Library.svelte.
  const HIDDEN_ROOT_FILES = new Set([GROUPS_BACKUP_FILE, SESSIONS_BACKUP_FILE])

  function sortEntries (list: NextcloudEntry[]): NextcloudEntry[] {
    const visible = writable ? list.filter((e) => e.isFolder || !HIDDEN_ROOT_FILES.has(e.name)) : list
    return [...visible].sort((a, b) => {
      if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1
      return a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' })
    })
  }

  function breadcrumbSegments (path: string): Array<{ label: string, path: string }> {
    const segments = path.split('/').filter((segment) => segment !== '')
    const crumbs: Array<{ label: string, path: string }> = [{ label: library.name, path: '' }]
    let accumulated = ''
    for (const segment of segments) {
      accumulated = accumulated === '' ? segment : accumulated + '/' + segment
      crumbs.push({ label: segment, path: accumulated })
    }
    return crumbs
  }

  async function load (path: string, forceRefresh = false): Promise<void> {
    loading = true
    errorMessage = ''
    selectedFile = null
    currentPath = path

    if (!forceRefresh) {
      const cached = storage.session.get(cacheKey(path))
      if (cached !== undefined) {
        try {
          const parsedCache = JSON.parse(cached) as { timestamp: number, entries: NextcloudEntry[] }
          if (Date.now() - parsedCache.timestamp < NEXTCLOUD_LIST_CACHE_TTL_MS) {
            entries = sortEntries(parsedCache.entries)
            loading = false
            return
          }
        } catch (e) {
          // cache corrompu : on ignore et on recharge depuis le proxy
        }
      }
    }

    try {
      const result = await listFolder(share, path)
      entries = sortEntries(result)
      storage.session.set(cacheKey(path), JSON.stringify({ timestamp: Date.now(), entries: result }))
    } catch (e) {
      entries = []
      errorMessage = e instanceof NextcloudError ? e.message : t('library.error.network')
    }
    loading = false
  }

  function onEntryClick (entry: NextcloudEntry): void {
    if (entry.isFolder) {
      void load(entry.path)
    } else if (looksLikeQcmFile(entry.name)) {
      selectedFile = entry
    }
  }

  // Préfixe la section dans le sélecteur d'envoi, pour la distinguer du
  // sous-dossier où le QCM atterrira réellement (voir onSendQcm) sans
  // avoir à ouvrir chaque section pour deviner — voir
  // docs/specs/nextcloud-user-storage-extensions.md, point 3.
  function qcmOptionLabel (entry: QcmEntry): string {
    // chemin complet pour une sous-section (« Maths / 6e »), qui est aussi celui des
    // sous-dossiers où le QCM atterrira
    const label = sectionLabel($sections, entry[4] ?? 0)
    return label !== '' ? `[${label}] ${entry[1]}` : entry[1]
  }

  function invalidateCurrentCache (): void {
    sessionStorage.removeItem(cacheKey(currentPath))
  }

  async function onSendQcm (): Promise<void> {
    if (selectedQcmId === '') return
    sendError = ''
    sending = true
    try {
      const qcmId = Number(selectedQcmId)
      const qcm = await QcmModel.load(qcmId)
      const content = JSON.stringify(await qcm.export(), null, 2)
      // Rangé dans le dossier de la section du QCM (un sous-dossier par niveau de
      // sous-section, créés au besoin), racine si sans section — calculé directement,
      // sans dépendre du dossier actuellement affiché — voir
      // docs/specs/nextcloud-user-storage-extensions.md, point 3.
      const entry = $qcms.list.find((e) => e[0] === qcmId)
      const folderPath = entry !== undefined ? sectionFolderPath($sections, entry[4] ?? 0) : ''
      await sendQcmToPersonalStorage(share, folderPath, qcm.name, content)
      sessionStorage.removeItem(cacheKey(folderPath))
      if (currentPath === folderPath) await load(currentPath, true)
      selectedQcmId = ''
    } catch (e) {
      sendError = e instanceof NextcloudError ? e.message : t('library.error.sendQcmFailed')
    }
    sending = false
  }

  async function onDeleteEntry (entry: NextcloudEntry): Promise<void> {
    if (!confirm(t('library.confirm.deleteFile', { name: entry.name }))) return
    deletingPath = entry.path
    try {
      await deleteFile(share, entry.path)
      if (selectedFile?.path === entry.path) selectedFile = null
      invalidateCurrentCache()
      await load(currentPath, true)
    } catch (e) {
      errorMessage = e instanceof NextcloudError ? e.message : t('library.error.deleteFailed')
    }
    deletingPath = ''
  }
</script>

{#key $currentLocale}
<div class="library-browser-layout">
  <div class="library-browser-files">
    <button class="button mb-3" on:click={() => dispatch('back')}>
      <i class="ri-arrow-left-line"></i>&nbsp;{t('library.browser.backButton')}
    </button>

    <nav class="breadcrumb mb-3" aria-label={t('library.browser.breadcrumbAriaLabel')}>
      <ul>
        {#each crumbs as crumb, index (crumb.path)}
          <li class={index === crumbs.length - 1 ? 'is-active' : ''}>
            {#if index === crumbs.length - 1}
              <span>{crumb.label}</span>
            {:else}
              <a href="#folder-{crumb.path}" on:click|preventDefault={() => { void load(crumb.path) }}>{crumb.label}</a>
            {/if}
          </li>
        {/each}
      </ul>
    </nav>

    <button class="button mb-3" on:click={() => { void load(currentPath, true) }}>
      <i class="ri-refresh-line"></i>&nbsp;{t('library.browser.refresh')}
    </button>

    {#if writable}
      <div class="field has-addons mb-3">
        <div class="control is-expanded">
          <div class="select is-fullwidth">
            <select bind:value={selectedQcmId} disabled={sending}>
              <option value="">{t('library.browser.sendHerePlaceholder')}</option>
              {#each $qcms.list as entry (entry[0])}
                <option value={entry[0]}>{qcmOptionLabel(entry)}</option>
              {/each}
            </select>
          </div>
        </div>
        <div class="control">
          <button class="button is-link" disabled={selectedQcmId === '' || sending} on:click={() => { void onSendQcm() }}>
            <i class="ri-upload-2-line"></i>&nbsp;{t('library.browser.sendButton')}
          </button>
        </div>
      </div>
      {#if sendError !== ''}
        <p class="has-text-danger mb-3">{sendError}</p>
      {/if}
    {/if}

    {#if loading}
      <p>{t('library.common.loading')}</p>
    {:else if errorMessage !== ''}
      <p class="has-text-danger">{errorMessage}</p>
    {:else if entries.length === 0}
      <p class="has-text-grey">{t('library.browser.emptyFolder')}</p>
    {:else}
      <ul class="menu-list">
        {#each entries as entry (entry.path)}
          <li class="is-flex is-align-items-center">
            <button
              class="button is-fullwidth is-justify-content-flex-start {selectedFile?.path === entry.path ? 'is-active' : ''}"
              disabled={!entry.isFolder && !looksLikeQcmFile(entry.name)}
              on:click={() => onEntryClick(entry)}
            >
              <i class={entry.isFolder ? 'ri-folder-line' : 'ri-file-text-line'}></i>&nbsp;{entry.name}
            </button>
            {#if writable && !entry.isFolder}
              <button
                class="button is-danger is-outlined ml-2"
                title={t('library.browser.deleteFileTitle')}
                disabled={deletingPath === entry.path}
                on:click={() => { void onDeleteEntry(entry) }}
              >
                <i class="ri-delete-bin-line"></i>
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <div class="library-browser-preview">
    {#if selectedFile !== null}
      {#key selectedFile.path}
        <!-- Seul le stockage personnel (writable) a une arborescence de dossiers qui est le
             reflet des sections locales : c'est là que l'import doit recréer les sections
             correspondantes. Les dossiers d'une bibliothèque commune sont le rangement de
             quelqu'un d'autre, on n'en fabrique pas de sections chez l'utilisateur. -->
        <LibraryPreview {library} file={selectedFile} {password} mapFoldersToSections={writable} />
      {/key}
    {:else}
      <p class="has-text-grey py-6 has-text-centered">
        <i class="ri-arrow-left-line"></i> {t('library.browser.selectFilePrompt')}
      </p>
    {/if}
  </div>
</div>
{/key}

<style>
  /* Aperçu à droite du navigateur plutôt qu'en remplacement de la liste :
     cliquer un autre fichier change juste le contenu du volet de droite,
     sans avoir à revenir en arrière au préalable. Même technique que
     .qcm-edition-markdown-panes (QCMEditionMarkdown.svelte) pour des
     ascenseurs indépendants : une hauteur explicite sur la ligne (pas
     min-height, qui ne plafonne rien sans cascade height:100% depuis
     html/body dans cette appli) + overflow-y:auto sur chaque volet.
  */
  .library-browser-layout {
    display: flex;
    gap: 1.5em;
    height: calc(100vh - 140px);
  }
  .library-browser-files {
    flex: 0 0 34%;
    min-width: 18em;
    overflow-y: auto;
    overflow-x: hidden;
  }
  .library-browser-preview {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    border-left: 1px solid #ddd;
    padding-left: 1.5em;
  }
  /* Fichier actuellement prévisualisé, repéré en bleu — is-active est déjà
     réattribué de façon réactive à chaque clic (selectedFile?.path ===
     entry.path), donc un seul fichier à la fois porte cette classe : changer
     de fichier retire automatiquement la couleur de l'ancien sans code
     supplémentaire, il ne manquait que le style visuel lui-même (Bulma seul
     ne colore pas .is-active sur un bouton nu). */
  .library-browser-files .button.is-active {
    color: #1a5cff;
    font-weight: bold;
  }
</style>
